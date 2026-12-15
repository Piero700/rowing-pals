// Every test time a rower or a coach typed in (decision 130): the history kept since test times can be saved from a session,
// and the rower's current entered time, which is only in the history once something has replaced it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { pagedIn, str, type Json } from "../calendar/calendarService";
import { enteredTestKey } from "./declaredBests";
import type { ResultRow } from "./pbHistory";
import type { RowerTestRow } from "./rowersService";

export interface EnteredTest {
  id: string;
  userId: string;
  /** The standard test it is ("2k"). */
  key: string;
  distanceM: number;
  timeMs: number;
  /** "YYYY-MM-DD": the day it was rowed. */
  setOn: string;
  createdAt: string;
  /** The session it was saved from. */
  workoutId: string | null;
}

/** The history with the current times that aren't in it yet, oldest first; the last of a test is the rower's current one. */
export function mergeEntered(history: readonly EnteredTest[], current: readonly EnteredTest[]): EnteredTest[] {
  const same = (a: EnteredTest, b: EnteredTest) =>
    a.userId === b.userId && a.key === b.key && a.distanceM === b.distanceM && a.timeMs === b.timeMs && a.setOn === b.setOn;
  return [...history, ...current.filter((c) => !history.some((h) => same(h, c)))]
    .sort((a, b) => a.setOn.localeCompare(b.setOn) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

/** As a photographed result reads, so a rower's history and tests take both. Only its day is known:
 *  it goes after that day's photographs, as the database makes the last one typed the rower's current time. */
export const asResult = (e: EnteredTest): ResultRow & RowerTestRow => ({
  id: e.id, user_id: e.userId, distance_key: e.key, distance_m: e.distanceM, time_ms: e.timeMs,
  split_ms: e.distanceM > 0 ? Math.round((e.timeMs * 500) / e.distanceM) : 0, set_at: `${e.setOn}T23:59:59`, entered: true,
});

/** Every typed-in standard test time of these rowers, oldest first. */
export async function enteredTests(client: SupabaseClient, userIds: string[]): Promise<EnteredTest[]> {
  if (userIds.length === 0) return [];
  const [history, current] = await Promise.all([
    pagedIn(client, "entered_test_history", "id, user_id, distance_key, distance_m, time_ms, set_on, workout_id, created_at", "user_id", userIds, ["user_id", "id"]),
    pagedIn(client, "declared_bests", "id, user_id, distance_m, time_ms, set_on, created_at", "user_id", userIds, ["user_id", "id"]),
  ]);
  const row = (r: Json, key: string): EnteredTest => ({
    id: str(r, "id"), userId: str(r, "user_id"), key, distanceM: Number(r.distance_m), timeMs: Number(r.time_ms), setOn: str(r, "set_on"),
    createdAt: str(r, "created_at"), workoutId: typeof r.workout_id === "string" ? r.workout_id : null,
  });
  return mergeEntered(
    history.map((r) => row(r, str(r, "distance_key"))),
    current.flatMap((r) => {
      const key = enteredTestKey(Number(r.distance_m), Number(r.time_ms));
      return key === null ? [] : [row(r, key)];
    }),
  );
}
