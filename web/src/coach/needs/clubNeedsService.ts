// Reads Needs doing's club jobs (decision 137) through each part's own reads. Every part answers on its own: one that
// fails, isn't for this coach (Payments is for admins only) or hasn't had its migration run simply gives no lines, and
// never stops the week's own lines from showing.
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadFeeNeedLines } from "../payments/feeNeeds";
import { loadRaceNeedLines } from "../races/raceService";
import { damageNeeds } from "../fleet/fleetRules";
import { loadFleet } from "../fleet/fleetService";
import { loadSafetyNeedLines } from "../safety/safetyNeeds";
import { categoriesOf, damageNeedsToLines, feeNeedsToLines, raceNeedsToLines, safetyNeedsToLines, safetyOutings } from "./clubNeeds";
import type { NeedLine, NeedsWeekData } from "./needsYouRules";

async function damageLines(client: SupabaseClient, clubId: string, now: Date): Promise<NeedLine[]> {
  const fleet = await loadFleet(client, clubId);
  if (!fleet) return [];
  return damageNeedsToLines(damageNeeds(fleet.items, fleet.openReports, fleet.uses, now), fleet.items, fleet.openReports, fleet.names);
}

async function safetyLines(client: SupabaseClient, clubId: string, data: NeedsWeekData, now: Date): Promise<NeedLine[]> {
  const outings = safetyOutings(data, now);
  if (outings.length === 0) return [];
  const found = await loadSafetyNeedLines(client, clubId, outings.map(({ squadIds: _squads, ...o }) => o), categoriesOf(data), now);
  return found ? safetyNeedsToLines(found, data, new Map(outings.map((o) => [o.id, o.squadIds]))) : [];
}

/** The club's jobs for this coach now: overdue fees and payments to confirm, race entries closing and British Rowing
 * numbers missing, open damage reports, and the week's outings short of a swim test or a launch driver. */
export async function loadClubNeeds(client: SupabaseClient, clubId: string, data: NeedsWeekData, now: Date = new Date()): Promise<NeedLine[]> {
  const parts = await Promise.allSettled([
    loadFeeNeedLines(client, clubId, now).then(feeNeedsToLines),
    loadRaceNeedLines(client, clubId, now).then(raceNeedsToLines),
    damageLines(client, clubId, now),
    safetyLines(client, clubId, data, now),
  ]);
  return parts.flatMap((part) => {
    if (part.status === "fulfilled") return part.value;
    console.warn("Some of Needs doing’s club jobs couldn’t be read:", part.reason instanceof Error ? part.reason.message : part.reason);
    return [];
  });
}
