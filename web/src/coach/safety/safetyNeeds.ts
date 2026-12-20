// What Needs doing reads for its safety lines (decision 137): the club's details, its rules and each outing's launch
// driver. Null until the migration has run, or for someone who can't see safety details, so the lines simply don't appear.
import type { SupabaseClient } from "@supabase/supabase-js";
import { safetyNeedLines, type OutingForSafety, type SafetyCategory, type SafetyNeedLine } from "./safetyRules";
import { loadAccess, loadLaunchDrivers, loadSafetyDetails, loadSafetyRules } from "./safetyService";

/** An outing before its launch driver is known. */
export type OutingInput = Omit<OutingForSafety, "launchDriverId">;

/** The safety lines for these outings, as plain data; null when there's nothing to show (no migration, or not allowed). */
export async function loadSafetyNeedLines(
  client: SupabaseClient, clubId: string, outings: readonly OutingInput[], categoryOf: (userId: string) => SafetyCategory, now: Date,
): Promise<SafetyNeedLine[] | null> {
  const access = await loadAccess(client, clubId);
  if (access === null || !access.canManage) return null;
  const [details, rules, drivers] = await Promise.all([
    loadSafetyDetails(client, null),
    loadSafetyRules(client, clubId),
    loadLaunchDrivers(client, outings.map((o) => o.id)),
  ]);
  if (details === null || rules === null || drivers === null) return null;
  return safetyNeedLines({ outings: outings.map((o) => ({ ...o, launchDriverId: drivers.get(o.id) ?? null })), details, categoryOf, rules, now });
}
