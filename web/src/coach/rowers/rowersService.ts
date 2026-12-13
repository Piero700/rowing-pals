// The reads behind a rower's page that the roster read doesn't cover (CoachingService, AthletePrivateService.details).
// Reads only: a coach sees their club's rowers, private ones included, because the database says so (decision 35),
// and posts are read exactly as the iPhone reads them, with no filter or column of our own that reaches around
// the database's rules on private posts (decision 106).

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "../../lib/fetchAllPages";
import { parseDay } from "../rules/calendarRules";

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

/** Signed links for `paths` in one request: path to link. A path that can't be signed, or a failed request, is just
 *  left out (the tile shows no photo), as on the iPhone. */
export async function photoUrls(client: SupabaseClient, paths: readonly string[]): Promise<Map<string, string>> {
  const signed = new Map<string, string>();
  if (paths.length === 0) return signed;
  try {
    const { data, error } = await client.storage.from(monitorsBucket).createSignedUrls([...paths], photoUrlSeconds);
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
