import type { SupabaseClient } from "@supabase/supabase-js";
import { call, codeOf, failure, missingTableCodes } from "../club/coachingTeamService";
import type { NeedLine } from "./needsYouRules";

// The ✓ on Needs doing (decision 130), shared by a club's coaches: docs/migrations/2026-12-15-web-phase-2.sql. Until that has
// run nothing is ticked, and ticking says the database needs updating.

/** One ticked line: what it said then, who ticked it and when. */
export interface FollowUpDone {
  facts: string;
  doneBy: string | null;
}

/** The club's ticked lines by item key. */
export async function loadFollowUpsDone(client: SupabaseClient, clubId: string): Promise<Map<string, FollowUpDone>> {
  const { data, error } = await client.from("follow_up_done").select("item_key, facts, done_by").eq("club_id", clubId)
    // The table keeps every ✓; only the latest can still hold, and one read brings a thousand.
    .order("done_at", { ascending: false }).limit(1000);
  if (error) {
    if (missingTableCodes.has(codeOf(error) as string)) return new Map();
    throw failure(error);
  }
  return new Map(((data ?? []) as { item_key: string; facts: string; done_by: string | null }[]).map((r) => [r.item_key, { facts: r.facts, doneBy: r.done_by }]));
}

/** Ticks these lines for every coach, or brings them back. Every line is tried; the first failure is thrown after. */
export async function setFollowUpsDone(client: SupabaseClient, clubId: string, lines: readonly Pick<NeedLine, "key" | "stamp">[], done: boolean): Promise<void> {
  const results = await Promise.allSettled(lines.map((l) =>
    call(client, "set_follow_up_done", { p_club: clubId, p_item_key: l.key, p_facts: l.stamp, p_done: done })));
  const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed) throw failed.reason;
}
