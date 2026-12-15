// Reading what a squad already has at a test, and saving a test day's times (`record_test_times`, 2026-12-15-web-phase-2.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import { call, pagedIn, str } from "../calendar/calendarService";
import { enteredTests } from "../rowers/enteredTests";
import type { Standing, TestResult } from "./testTimes";

/** Each rower's typed-in times and photographed results at the test `key`. A rower with none isn't in it. */
export async function loadStandings(client: SupabaseClient, userIds: string[], key: string): Promise<Map<string, Standing>> {
  if (userIds.length === 0) return new Map();
  const [entered, photos] = await Promise.all([
    enteredTests(client, userIds),
    pagedIn(client, "test_results", "id, user_id, distance_key, distance_m, time_ms, set_at", "user_id", userIds, ["user_id", "id"]),
  ]);
  const of = (id: string): Standing => ({
    entered: entered.filter((e) => e.userId === id && e.key === key),
    photos: photos.filter((r) => str(r, "user_id") === id && str(r, "distance_key") === key)
      .map((r) => ({ distanceM: Number(r.distance_m), timeMs: Number(r.time_ms), setAt: str(r, "set_at") })),
  });
  return new Map(userIds.map((id) => [id, of(id)]));
}

/** Saves these rowers' results as their test times on the session's day: all of them, or none. */
export async function recordTestTimes(client: SupabaseClient, workoutId: string, rows: { userId: string; result: TestResult }[]): Promise<void> {
  await call(client, "record_test_times", {
    p_workout: workoutId, p_rows: rows.map((r) => ({ user_id: r.userId, distance_m: r.result.distanceM, time_ms: r.result.timeMs })),
  });
}
