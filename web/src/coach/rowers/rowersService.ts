// The reads behind a rower's page that the roster read doesn't cover (CoachingService, AthletePrivateService.details).
// Reads only: a coach sees their club's rowers, private ones included, because the database says so (decision 35),
// and posts are read exactly as the iPhone reads them, with no filter or column of our own that reaches around
// the database's rules on private posts (decision 106).

import type { SupabaseClient } from "@supabase/supabase-js";
import { sorted } from "../rules/clubTestRules";
import { fetchAllPages } from "../../lib/fetchAllPages";
import { loadClubPractices, loadMarksFor, type Json } from "../calendar/calendarService";
import type { ResultRow } from "./pbHistory";
import { parseDay } from "../rules/calendarRules";
import type { AttendanceMark, Practice } from "../rules/calendarTypes";
import type { LinkedSegment } from "../rules/workoutRules";
import { startedPractices } from "../rules/coachingRules";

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
  return new Error(typeof message === "string" ? message : "Couldn’t load the rower.");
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
  /** Typed in, not photographed. */
  entered?: boolean;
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

/** A session posted for a set workout, with its pieces (WorkoutService.linkedSessions). */
export interface LinkedSession {
  userId: string;
  workoutId: string;
  segments: LinkedSegment[];
}

/** The registers of some days: what attendance is counted from. */
export interface AttendanceReads {
  /** Started, uncancelled sessions only. */
  practices: Practice[];
  marks: AttendanceMark[];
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

/** The register marks of the sessions started from `from` up to `until`. A failed read throws, so the page can say
 *  attendance isn't there rather than show everyone with no sessions. */
export async function attendanceReads(client: SupabaseClient, clubId: string, from: Date, until: Date, now: Date): Promise<AttendanceReads> {
  const practices = startedPractices(await loadClubPractices(client, clubId, from, until), now);
  return { practices, marks: await loadMarksFor(client, practices.map((p) => p.id)) };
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
    return sorted(rows);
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
