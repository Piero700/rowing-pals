// The reads behind a rower's page that the roster read doesn't cover (CoachingService, AthletePrivateService.details).
// Reads only: a coach sees their club's rowers, private ones included, because the database says so (decision 35),
// and posts are read exactly as the iPhone reads them, with no filter or column of our own that reaches around
// the database's rules on private posts (decision 106).

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "../../lib/fetchAllPages";
import { audiences as audiencesOf, decodePieces, loadClubPractices, loadMarksFor, loadTerms, pagedIn, paged, str, type Json } from "../calendar/calendarService";
import type { ResultRow } from "./pbHistory";
import { dayText, parseDay, term } from "../rules/calendarRules";
import type { AttendanceMark, Practice, RegisterMark, WorkoutAttendance, WorkoutPiece } from "../rules/calendarTypes";
import type { LinkedSegment } from "../rules/workoutRules";
import { attendanceOver, startedPractices } from "../rules/coachingRules";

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

/** A set workout as Compare and attendance read it. */
export interface SetWorkout {
  id: string;
  /** "YYYY-MM-DD". */
  workoutDate: string;
  title: string;
  pieces: WorkoutPiece[];
}

/** A session posted for a set workout, with its pieces (WorkoutService.linkedSessions). */
export interface LinkedSession {
  userId: string;
  workoutId: string;
  segments: LinkedSegment[];
}

/** What attendance is counted from (`attendanceOver`'s input), and with `results` each workout's linked sessions. */
export interface AttendanceReads {
  workouts: SetWorkout[];
  audiences: Map<string, Set<string>>;
  posted: Map<string, Set<string>>;
  /** Started, uncancelled practices only. */
  practices: Practice[];
  marks: AttendanceMark[];
  /** Empty unless asked for. */
  linked: LinkedSession[];
}

export const linkedColumns = "id, user_id, workout_id, session_date, segments(position, label, distance_m, time_ms, split_ms, rate, rep_distance_m)";

/** A segment as WorkoutService.linkedSessions reads it: a missing split worked out from the time and distance. */
export function linkedSegment(sessionDate: string, s: Json): LinkedSegment {
  const distanceM = typeof s.distance_m === "number" ? s.distance_m : 0;
  const timeMs = typeof s.time_ms === "number" ? s.time_ms : 0;
  const splitMs = typeof s.split_ms === "number" ? s.split_ms : distanceM > 0 ? Math.trunc(timeMs / (distanceM / 500)) : 0;
  return {
    sessionDate, position: typeof s.position === "number" ? s.position : 0, label: typeof s.label === "string" ? s.label : "main",
    distanceM, timeMs, splitMs, rate: typeof s.rate === "number" ? s.rate : null,
    repDistanceM: typeof s.rep_distance_m === "number" ? s.rep_distance_m : null,
  };
}

/**
 * The reads behind attendance over `since` to `lastDay` ("YYYY-MM-DD", both included): the club's set workouts in it,
 * who each is for and who posted for it, and the register marks of the practices started from `from` up to `until`.
 * The Rowers page and Compare both count from these, so the two never disagree. A failed workout read throws;
 * practices and marks that can't be read are simply none, as on the iPhone.
 */
export async function attendanceReads(
  client: SupabaseClient, clubId: string, from: Date, until: Date, lastDay: string, now: Date, results = false,
): Promise<AttendanceReads> {
  const since = dayText(from);
  const rows = await paged<Json>((a, b) =>
    client.from("coach_workouts").select("id, workout_date, title, pieces").eq("club_id", clubId)
      .gte("workout_date", since).lte("workout_date", lastDay).order("workout_date").order("id").range(a, b) as never);
  const workouts: SetWorkout[] = rows.map((w) => ({
    id: str(w, "id"), workoutDate: str(w, "workout_date"), title: typeof w.title === "string" ? w.title : "",
    pieces: decodePieces(w.pieces),
  }));
  const ids = workouts.map((w) => w.id);
  const [audiences, postings] = await Promise.all([
    audiencesOf(client, "workout_audiences", "p_workouts", "workout_id", ids),
    pagedIn(client, "sessions", results ? linkedColumns : "user_id, workout_id", "workout_id", ids, ["id"]),
  ]);
  const posted = new Map<string, Set<string>>();
  const linked: LinkedSession[] = [];
  for (const row of postings) {
    const workout = str(row, "workout_id");
    const set = posted.get(workout) ?? new Set<string>();
    set.add(str(row, "user_id"));
    posted.set(workout, set);
    if (results) {
      const day = typeof row.session_date === "string" ? row.session_date : "";
      const segments = Array.isArray(row.segments) ? (row.segments as Json[]) : [];
      linked.push({ userId: str(row, "user_id"), workoutId: workout, segments: segments.map((s) => linkedSegment(day, s)) });
    }
  }
  let practices: Practice[] = [];
  let marks: AttendanceMark[] = [];
  try {
    practices = startedPractices(await loadClubPractices(client, clubId, from, until), now);
    marks = await loadMarksFor(client, practices.map((p) => p.id));
  } catch {
    // Practices' registers are extra: the workouts' attendance still shows.
    practices = [];
  }
  return { workouts, audiences: new Map(Object.entries(audiences)), posted, practices, marks, linked };
}

/**
 * Each rower's attendance at the last eight weeks' set workouts and practices (CoachingViewModel.loadAttendance): a
 * workout counts once its day is over, or on its day once they've posted for it; each register mark counts as one more
 * set, Present and Late attended, Excused left out. A failed workout read throws (the page then shows the list
 * without attendance); practices and marks that can't be read are simply not counted, as on the iPhone.
 */
export async function rosterAttendance(client: SupabaseClient, clubId: string, now: Date): Promise<Map<string, WorkoutAttendance>> {
  const today = dayText(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - attendanceDays);
  const reads = await attendanceReads(client, clubId, start, now, today, now);
  return attendanceOver({ ...reads, since: dayText(start), today, now });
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
 *  read is no club tests, as on the iPhone (`try?`); the Club page passes `strict` so it can say so and offer Try again. */
export async function clubTests(client: SupabaseClient, clubId: string, strict = false): Promise<ClubTestRow[]> {
  try {
    const { data, error } = await client.from("club_tests").select("id, label, distance_m, duration_ms").eq("club_id", clubId);
    if (error) {
      if (strict) throw error;
      return [];
    }
    const rows = ((data ?? []) as { id: string; label: string; distance_m: number | null; duration_ms: number | null }[])
      .map((r) => ({ id: r.id, label: r.label, distanceM: r.distance_m, durationMs: r.duration_ms }));
    return rows.sort((a, b) => {
      if (a.distanceM !== null && b.distanceM !== null) return a.distanceM - b.distanceM;
      if (a.distanceM !== null) return -1;
      if (b.distanceM !== null) return 1;
      return (a.durationMs ?? 0) - (b.durationMs ?? 0);
    });
  } catch (e) {
    if (strict) throw e;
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

// MARK: - Coach-entered test scores (decision 117, coach web app 2.17)

/** One of a rower's typed-in bests (`declared_bests`) that a coach entered. */
export interface DeclaredBestRow {
  id: string;
  distanceM: number;
  timeMs: number;
  /** "YYYY-MM-DD": the day it was rowed. */
  setOn: string;
  /** The coach who typed it in. */
  enteredBy: string;
}

/** The scores coaches typed in for one rower, newest first. A coach can read all of a rower's bests (`coach_read`); only
 *  the ones with `entered_by` are listed, the rower's own are theirs to manage. Before the coach-entered-bests migration (no `entered_by` column) there is nothing: an empty list. */
export async function coachEnteredBests(client: SupabaseClient, userId: string): Promise<DeclaredBestRow[]> {
  const { data, error } = await client.from("declared_bests").select("id, distance_m, time_ms, set_on, entered_by")
    .eq("user_id", userId).not("entered_by", "is", null).order("set_on", { ascending: false }).order("id");
  if (error) {
    // Only "the migration hasn't run" is tolerated (no such column: nothing was ever entered); anything else is shown.
    const { code, message } = error as { code?: string; message?: string };
    if (code === "42703" || /entered_by/.test(message ?? "") && /does not exist|could not find/i.test(message ?? "")) return [];
    throw failure(error);
  }
  return ((data ?? []) as { id: string; distance_m: number; time_ms: number; set_on: string; entered_by: string }[])
    .map((r) => ({ id: r.id, distanceM: r.distance_m, timeMs: r.time_ms, setOn: r.set_on, enteredBy: r.entered_by }));
}

/** `coach_set_declared_best`: types in a rower's score for one test, replacing their best for that test. The database's
 *  message (distance, time, date or "You can only add scores for rowers you coach.") comes back unchanged. */
export async function coachSetDeclaredBest(client: SupabaseClient, userId: string, distanceM: number, durationMs: number, on: string): Promise<void> {
  const { error } = await client.rpc("coach_set_declared_best", { p_user: userId, p_distance_m: distanceM, p_duration_ms: durationMs, p_on: on });
  if (error) throw failure(error);
}

/** `coach_delete_declared_best`: removes a score a coach typed in. */
export async function coachDeleteDeclaredBest(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc("coach_delete_declared_best", { p_id: id });
  if (error) throw failure(error);
}
