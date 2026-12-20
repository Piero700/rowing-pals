// Needs doing's open damage reports (decision 137), as plain data for coach/needs to turn into lines.
import type { SupabaseClient } from "@supabase/supabase-js";
import { damageNeeds } from "./fleetRules";
import type { DamageNeedLine } from "./fleetRules";
import { loadFleet } from "./fleetService";

export type { DamageNeedLine };

/** The club's open damage reports, crewed soonest first; none until the migration has run. */
export async function loadDamageNeeds(client: SupabaseClient, clubId: string, now: Date = new Date()): Promise<DamageNeedLine[]> {
  const fleet = await loadFleet(client, clubId);
  return fleet ? damageNeeds(fleet.items, fleet.openReports, fleet.uses, now) : [];
}
