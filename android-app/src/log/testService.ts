import { getSupabase, rowsOf } from "@/lib/supabase";
import { clubTest, sortTests, type ClubTestRow, type ErgEvent, type Test } from "./tests";

const EVENT_GRACE_MS = 6 * 3_600_000;

/** The tests a club's coaches added. */
export async function clubTests(clubId: string | null): Promise<Test[]> {
  if (!clubId) return [];
  return sortTests(rowsOf<ClubTestRow[]>(await getSupabase().from("club_tests").select("id, label, distance_m, duration_ms").eq("club_id", clubId)).map(clubTest));
}

/** The club's erg events that are on, or finished in the last few hours. */
export async function openEvents(clubId: string | null): Promise<ErgEvent[]> {
  if (!clubId) return [];
  const now = Date.now();
  return rowsOf(await getSupabase().from("erg_events").select("*").eq("club_id", clubId).lte("starts_at", new Date(now).toISOString()).gte("ends_at", new Date(now - EVENT_GRACE_MS).toISOString()).order("starts_at"));
}
