// The reads of CoachingService.load: a club's rowing members and what the predictions need, read once.

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "../../lib/fetchAllPages";
import { historyDays, isoDay, sessionColumns, type AthleteDetails, type DeclaredBest, type SessionRow } from "./predictionHistory";

/** CoachingRules.historyDays: how far back the daily totals go. */
export const totalsDays = 60;

export interface RosterProfile {
  id: string;
  display_name: string;
  avatar_path: string | null;
  category: string;
  gender: string | null;
  is_private: boolean | null;
  is_coach: boolean | null;
  weekly_target_m: number;
  created_at: string;
}

export interface RosterSquad {
  id: string;
  name: string;
  memberIds: string[];
}

export interface DailyTotal {
  user_id: string;
  day: string;
  distance_m: number;
  session_count: number;
}

export interface TestRow {
  user_id: string;
  distance_key: string;
  distance_m: number;
  time_ms: number;
  split_ms: number;
  set_at: string;
}

export type UserSessionRow = SessionRow & { user_id: string };

export interface RosterData {
  profiles: RosterProfile[];
  squads: RosterSquad[];
  totals: DailyTotal[];
  sessions: UserSessionRow[];
  twoKs: TestRow[];
  /** By rower id. Empty when the coaching migration hasn't run (a coach can't read them). */
  privateDetails: Record<string, AthleteDetails>;
  /** Bests each rower typed in (decision 64); empty before the migration. */
  declaredBests: DeclaredBest[];
  /** True when the declared bests couldn't be read (predictions go on without them; "No erg posts" can't be judged). */
  declaredBestsFailed?: boolean;
}

/** A database error as a plain Error carrying its message, so it shows as it comes. */
function failure(error: unknown): Error {
  if (error instanceof Error) return error;
  const message = (error as { message?: unknown } | null)?.message;
  return new Error(typeof message === "string" ? message : "Couldn't load the squad.");
}

/** The rows of a paged read; the client's untyped rows are taken as `T`. */
async function paged<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<T[]> {
  try {
    return (await fetchAllPages<unknown>(page)) as T[];
  } catch (error) {
    throw failure(error);
  }
}

function daysBefore(asOf: Date, days: number): string {
  const earliest = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() - days);
  return isoDay(earliest);
}

/** Reads the club's roster and the last `daysBeforeAsOf` days of sessions before `asOf`. `asOf` must be the EARLIEST
 *  day a caller will ask a prediction for (every later day then has its full 90-day window); callers pass it. */
export async function loadRosterData(
  client: SupabaseClient,
  clubId: string,
  asOf: Date,
  daysBeforeAsOf = historyDays,
): Promise<RosterData> {
  const profiles = await paged<RosterProfile>((from, to) =>
    client
      .from("profiles")
      .select("id, display_name, avatar_path, category, gender, is_private, is_coach, weekly_target_m, created_at")
      .eq("club_id", clubId)
      // Coach-only accounts aren't rowers to coach (decision 34).
      .eq("is_rower", true)
      .order("id")
      .range(from, to),
  );

  const squadsRead = await client.from("squads").select("id, name, squad_members(user_id)").eq("club_id", clubId);
  if (squadsRead.error) throw failure(squadsRead.error);
  const squads = ((squadsRead.data ?? []) as { id: string; name: string; squad_members: { user_id: string }[] }[])
    .map((s) => ({ id: s.id, name: s.name, memberIds: s.squad_members.map((m) => m.user_id) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  const ids = profiles.map((p) => p.id);
  if (ids.length === 0) {
    return { profiles: [], squads, totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [] };
  }

  const since = daysBefore(asOf, totalsDays);
  // Sessions reach back further: the engine's personal Paul's Law reads 90 days of all-out pieces (v1.7).
  const sessionsSince = daysBefore(asOf, daysBeforeAsOf);
  const [totals, sessions, twoKs, privateRead, declared] = await Promise.all([
    paged<DailyTotal>((from, to) =>
      client.from("daily_totals").select("user_id, day, distance_m, session_count")
        .in("user_id", ids).gte("day", since).order("user_id").order("day").range(from, to),
    ),
    paged<UserSessionRow>((from, to) =>
      client.from("sessions").select("user_id, " + sessionColumns)
        .in("user_id", ids).eq("type", "erg").gte("session_date", sessionsSince).order("id").range(from, to),
    ),
    paged<TestRow>((from, to) =>
      client.from("test_results").select("user_id, distance_key, distance_m, time_ms, split_ms, set_at")
        .in("user_id", ids).eq("distance_key", "2k").order("user_id").order("set_at").order("id").range(from, to),
    ),
    // Before the coaching migration a coach can't read these; predictions then use sessions alone.
    client.rpc("coach_athlete_details", { p_users: ids }),
    // Before the migration this can't be read: no bests, not a failure.
    paged<DeclaredBest>((from, to) =>
      client.from("declared_bests").select().in("user_id", ids).order("id").range(from, to),
    ).then((rows) => ({ rows, failed: false }), () => ({ rows: [] as DeclaredBest[], failed: true })),
  ]);

  const privateDetails: Record<string, AthleteDetails> = {};
  if (!privateRead.error) {
    for (const row of (privateRead.data ?? []) as (AthleteDetails & { user_id: string })[]) {
      privateDetails[row.user_id] = { birth_date: row.birth_date, weight_kg: row.weight_kg };
    }
  }

  return { profiles, squads, totals, sessions, twoKs, privateDetails, declaredBests: declared.rows, declaredBestsFailed: declared.failed };
}
