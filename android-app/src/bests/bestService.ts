import type { SupabaseClient } from "@supabase/supabase-js";
import { isoDay } from "@/lib/dates";
import { rowsOf } from "@/lib/supabase";
import type { SavedBest } from "./bestRow";

export async function myBests(client: SupabaseClient, userId: string): Promise<SavedBest[]> {
  return rowsOf(await client.from("declared_bests").select().eq("user_id", userId).order("distance_m"));
}

/** Replaces someone's bests. One that hasn't changed keeps the day it was entered, as it only counts for 30 days. */
export async function saveBests(client: SupabaseClient, userId: string, bests: readonly { distanceM: number; timeMs: number }[], previous: readonly SavedBest[]): Promise<void> {
  const today = isoDay(new Date());
  const rows = bests.map(({ distanceM, timeMs }) => {
    const kept = previous.find((p) => p.distance_m === distanceM && p.time_ms === timeMs);
    return { ...(kept ? { id: kept.id } : {}), distance_m: distanceM, time_ms: timeMs, set_on: kept?.set_on ?? today, user_id: userId };
  });
  const removed = await client.from("declared_bests").delete().eq("user_id", userId);
  if (removed.error) throw removed.error;
  // One at a time in two groups, because rows sent together must all have the same columns.
  for (const group of [rows.filter((r) => "id" in r), rows.filter((r) => !("id" in r))]) {
    if (group.length === 0) continue;
    const { error } = await client.from("declared_bests").insert(group);
    if (error) throw error;
  }
}
