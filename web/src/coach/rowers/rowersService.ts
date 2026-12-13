// The reads behind a rower's page that the roster read doesn't cover (CoachingService, AthletePrivateService.details).
// Reads only: a coach sees their club's rowers, private ones included, because the database says so (decision 35),
// and posts are read exactly as the iPhone reads them, with no filter or column of our own that reaches around
// the database's rules on private posts (decision 106).

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "../../lib/fetchAllPages";
import { audiences as audiencesOf, loadClubPractices, loadMarksFor, loadTerms, pagedIn, paged, str } from "../calendar/calendarService";
import type { ResultRow } from "./pbHistory";
import { dayText, parseDay, term } from "../rules/calendarRules";
import type { AttendanceMark, RegisterMark, WorkoutAttendance } from "../rules/calendarTypes";
import { addingPractices, attendance } from "../rules/coachingRules";

/** Signed monitor-photo links last an hour (the iPhone's `expiresIn: 3600`). */
export const photoUrlSeconds = 3600;
/** The bucket monitor photos live in. */
export const monitorsBucket = "monitors";
/** How many of a rower's latest posts their page shows. */
export const postTileLimit = 30;

/** A database error as a plain Error carrying its message unchanged, so it shows as it comes. */
function failure(error: unknown): Error {
  if (error instanceof Error) return error;
  const message = (error as { message?: unknown } | null)?.message;
  return new Error(typeof message === "string" ? message : "Couldn't load the rower.");
}

/** One rower's private details. `weightKg` is null when the database withheld it (a junior's, until their guardian
 *  agrees: decision 107), which the page shows as no weight at all. */
export interface AthleteDetail {
  birthDate: Date | null;
  weightKg: number | null;
}

/** `coach_athlete_details`: the details of the rowers the caller coaches. A rower the database returns nothing for is
 *  simply missing from the result. */
export async function athleteDetails(client: SupabaseClient, ids: readonly string[]): Promise<Record<string, AthleteDetail>> {
  if (ids.length === 0) return {};
  const { data, error } = await client.rpc("coach_athlete_details", { p_users: [...ids] });
  if (error) throw failure(error);
  const details: Record<string, AthleteDetail> = {};
  for (const row of (data ?? []) as { user_id: string; birth_date: string | null; weight_kg: number | null }[]) {
    details[row.user_id] = {
      birthDate: row.birth_date ? parseDay(row.birth_date) : null,
      weightKg: row.weight_kg ?? null,
    };
  }
  return details;
}

/** A post's square on a rower's page. */
export interface PostTile {
  sessionId: string;
  photoUrl: string | null;
}

/** Signed links for `paths` in one request (monitor photos unless a `bucket` is named, as the selfies' are): path to link. A path that can't be signed, or a failed request, is just
 *  left out (the tile shows no photo), as on the iPhone. */
export async function photoUrls(client: SupabaseClient, paths: readonly string[], bucket: string = monitorsBucket): Promise<Map<string, string>> {
  const signed = new Map<string, string>();
  if (paths.length === 0) return signed;
  try {
    const { data, error } = await client.storage.from(bucket).createSignedUrls([...paths], photoUrlSeconds);
    if (error || !data) return signed;
    for (const item of data) {
      if (!item.error && item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
    }
  } catch {
    // No photos is better than no page.
  }
  return signed;
}

/** Their latest posts' first monitor photos, newest first, with links signed in one request. Whatever the database
 *  lets this coach see is what comes back. */
export async function rowerPosts(client: SupabaseClient, userId: string): Promise<PostTile[]> {
  const { data, error } = await client
    .from("sessions")
    .select("id, segments(position, monitor_photo_path)")
    .eq("user_id", userId)
    .order("posted_at", { ascending: false })
    .limit(postTileLimit);
  if (error) throw failure(error);
  const rows = (data ?? []) as unknown as { id: string; segments: { position: number; monitor_photo_path: string | null }[] }[];
  const paths = rows.map((row) => [...row.segments].sort((a, b) => a.position - b.position)[0]?.monitor_photo_path ?? null);
  const signed = await photoUrls(client, paths.filter((p): p is string => p !== null));
  return rows.map((row, i) => ({ sessionId: row.id, photoUrl: paths[i] === null ? null : signed.get(paths[i] as string) ?? null }));
}

/** One of a rower's test results (`test_results`). */
export interface RowerTestRow {
  user_id: string;
  distance_key: string;
  distance_m: number;
  time_ms: number;
  split_ms: number;
  set_at: string;
}

/** Every test result of one rower, newest first. */
export async function rowerTests(client: SupabaseClient, userId: string): Promise<RowerTestRow[]> {
  try {
    return await fetchAllPages<RowerTestRow>((from, to) =>
      client.from("test_results").select("user_id, distance_key, distance_m, time_ms, split_ms, set_at")
        .eq("user_id", userId).order("set_at", { ascending: false }).order("id").range(from, to),
    );
  } catch (error) {
    throw failure(error);
  }
}

// MARK: - The roster's attendance and a rower's marks

/** How far back attendance counts (decision 62): eight weeks. */
export const attendanceDays = 7 * 8;

/**
 * Each rower's attendance at the last eight weeks' set workouts and practices (CoachingViewModel.loadAttendance): a
 * workout counts once its day is over, or on its day once they've posted for it; each register mark counts as one more
 * set, Present and Late attended, Excused left out. A failed workout read throws (the page then shows the list
 * without attendance); practices and marks that can't be read are simply not counted, as on the iPhone.
 */
export async function rosterAttendance(client: SupabaseClient, clubId: string, now: Date): Promise<Map<string, WorkoutAttendance>> {
  const today = dayText(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - attendanceDays);
  const since = dayText(start);
  const workouts = await paged<{ id: string; workout_date: string }>((from, to) =>
    client.from("coach_workouts").select("id, workout_date").eq("club_id", clubId)
      .gte("workout_date", since).lte("workout_date", today).order("workout_date").order("id").range(from, to) as never);
  const ids = workouts.map((w) => w.id);
  const [audiences, postings] = await Promise.all([
    audiencesOf(client, "workout_audiences", "p_workouts", "workout_id", ids),
    pagedIn(client, "sessions", "user_id, workout_id", "workout_id", ids, ["id"]),
  ]);
  const posted = new Map<string, Set<string>>();
  for (const row of postings) {
    const workout = str(row, "workout_id");
    const set = posted.get(workout) ?? new Set<string>();
    set.add(str(row, "user_id"));
    posted.set(workout, set);
  }
  const fromWorkouts = attendance(
    workouts.map((w) => ({ id: w.id, workoutDate: w.workout_date })),
    new Map(Object.entries(audiences)), posted, since, today,
  );
  let marks: AttendanceMark[] = [];
  try {
    const practices = (await loadClubPractices(client, clubId, start, now)).filter((p) => !p.cancelled && p.startsAt <= now);
    marks = await loadMarksFor(client, practices.map((p) => p.id));
  } catch {
    // Practices' registers are extra: the workouts' attendance still shows.
  }
  const total = addingPractices(marks, Object.fromEntries(fromWorkouts));
  return new Map(Object.entries(total));
}

/** This term's register marks for one rower, oldest practice first, and what to call the span (decision 39). Marks are
 *  extra: when they can't be read the page still shows, with none. */
export async function termMarks(
  client: SupabaseClient, clubId: string, userId: string, now: Date,
): Promise<{ marks: RegisterMark[]; span: string }> {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let terms: Awaited<ReturnType<typeof loadTerms>> = [];
  try {
    terms = await loadTerms(client, clubId);
  } catch {
    // Without terms the span is the last eight weeks.
  }
  const current = term(dayText(today), terms);
  const termStart = current ? parseDay(current.startsOn) : null;
  const from = termStart ?? new Date(today.getFullYear(), today.getMonth(), today.getDate() - attendanceDays);
  const span = termStart ? "this term" : "last 8 weeks";
  try {
    const started = (await loadClubPractices(client, clubId, from, now)).filter((p) => !p.cancelled && p.startsAt <= now);
    const order = new Map(started.map((p) => [p.id, p.startsAt.getTime()]));
    const all = await loadMarksFor(client, started.map((p) => p.id));
    const marks = all.filter((m) => m.userId === userId)
      .sort((a, b) => (order.get(a.practiceId) ?? 0) - (order.get(b.practiceId) ?? 0)).map((m) => m.mark);
    return { marks, span };
  } catch {
    return { marks: [], span };
  }
}

/** A test the club added next to the standard nine (`club_tests`). */
export interface ClubTestRow {
  id: string;
  label: string;
  distanceM: number | null;
  durationMs: number | null;
}

/** The club's own tests, distance tests shortest first and then timed tests shortest first (ClubTest.sorted). A failed
 *  read is no club tests, as on the iPhone (`try?`). */
export async function clubTests(client: SupabaseClient, clubId: string): Promise<ClubTestRow[]> {
  try {
    const { data, error } = await client.from("club_tests").select("id, label, distance_m, duration_ms").eq("club_id", clubId);
    if (error) return [];
    const rows = ((data ?? []) as { id: string; label: string; distance_m: number | null; duration_ms: number | null }[])
      .map((r) => ({ id: r.id, label: r.label, distanceM: r.distance_m, durationMs: r.duration_ms }));
    return rows.sort((a, b) => {
      if (a.distanceM !== null && b.distanceM !== null) return a.distanceM - b.distanceM;
      if (a.distanceM !== null) return -1;
      if (b.distanceM !== null) return 1;
      return (a.durationMs ?? 0) - (b.durationMs ?? 0);
    });
  } catch {
    return [];
  }
}

// MARK: - PB history

/** A rower's display name for the header under "PB history", or null when it can't be read (PBHistoryViewModel's
 *  `try?`). */
export async function rowerName(client: SupabaseClient, userId: string): Promise<string | null> {
  try {
    const { data, error } = await client.from("profiles").select("display_name").eq("id", userId).maybeSingle();
    if (error) return null;
    return (data as { display_name?: string } | null)?.display_name ?? null;
  } catch {
    return null;
  }
}

/** Every result one rower has at one test, oldest first, exactly the iPhone's read: nothing filtered but the rower and
 *  the test. */
export async function testResults(client: SupabaseClient, userId: string, distanceKey: string): Promise<ResultRow[]> {
  try {
    return await fetchAllPages<ResultRow>((from, to) =>
      client.from("test_results").select("id, distance_m, time_ms, set_at")
        .eq("user_id", userId).eq("distance_key", distanceKey).order("set_at").order("id").range(from, to),
    );
  } catch (error) {
    throw failure(error);
  }
}
