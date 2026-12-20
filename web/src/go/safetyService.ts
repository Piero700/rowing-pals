import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissing, type Me, type Row } from "./goData";

/** The rower's own safety details, as safety_details() gives them (medical notes only to the rower, coaches and the
 * safety officer). */
export interface MySafety {
  emergencyName: string;
  emergencyPhone: string;
  emergencyRelation: string;
  medicalNotes: string;
  medicalUpdatedAt: Date | null;
  brNumber: string;
  swimTestOn: string | null;
  capsizeDrillOn: string | null;
  carDriver: boolean;
}

/** What the club asks of the rower's category. */
export interface SafetyRules {
  needsSwimTest: boolean;
  needsCapsizeDrill: boolean;
  needsContact: boolean;
  needsBrToRace: boolean;
}

/** The club's defaults when it has no row: everything, the British Rowing number only for seniors. */
export const defaultRules = (category: Me["category"]): SafetyRules => ({
  needsSwimTest: true,
  needsCapsizeDrill: true,
  needsContact: true,
  needsBrToRace: category === "senior",
});

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Null where the database has no safety details yet. */
export async function loadMySafety(client: SupabaseClient, me: Pick<Me, "id">): Promise<MySafety | null> {
  const { data, error } = await client.rpc("safety_details", { p_users: [me.id] });
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  const r = (((data ?? []) as Row[]).find((x) => x.user_id === me.id) ?? {}) as Row;
  return {
    emergencyName: text(r.emergency_name),
    emergencyPhone: text(r.emergency_phone),
    emergencyRelation: text(r.emergency_relation),
    medicalNotes: text(r.medical_notes),
    medicalUpdatedAt: r.medical_updated_at ? new Date(r.medical_updated_at as string) : null,
    brNumber: text(r.br_number),
    swimTestOn: (r.swim_test_on as string | null) ?? null,
    capsizeDrillOn: (r.capsize_drill_on as string | null) ?? null,
    carDriver: r.car_driver === true,
  };
}

/** Null where the database has no rules yet. */
export async function loadMyRules(client: SupabaseClient, me: Me): Promise<SafetyRules | null> {
  if (!me.clubId) return null;
  const { data, error } = await client.from("club_safety_rules")
    .select("category, needs_swim_test, needs_capsize_drill, needs_contact, needs_br_to_race").eq("club_id", me.clubId);
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  const r = ((data ?? []) as Row[]).find((x) => x.category === me.category);
  if (!r) return defaultRules(me.category);
  return {
    needsSwimTest: r.needs_swim_test === true,
    needsCapsizeDrill: r.needs_capsize_drill === true,
    needsContact: r.needs_contact === true,
    needsBrToRace: r.needs_br_to_race === true,
  };
}

export const hasContact = (s: Pick<MySafety, "emergencyName" | "emergencyPhone">): boolean =>
  s.emergencyName.trim() !== "" && s.emergencyPhone.trim() !== "";

export type SafetyDraft = Pick<MySafety, "emergencyName" | "emergencyPhone" | "emergencyRelation" | "medicalNotes" | "brNumber" | "carDriver">;

/** Only what changed, in save_my_safety's keys; '' clears one. */
export function changedDetails(before: SafetyDraft, after: SafetyDraft): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  const pairs: [keyof SafetyDraft, string][] = [
    ["emergencyName", "emergency_name"],
    ["emergencyPhone", "emergency_phone"],
    ["emergencyRelation", "emergency_relation"],
    ["medicalNotes", "medical_notes"],
    ["brNumber", "br_number"],
  ];
  for (const [field, key] of pairs) {
    const a = String(before[field]).trim();
    const b = String(after[field]).trim();
    if (field === "brNumber" ? a.toUpperCase() !== b.toUpperCase() : a !== b) out[key] = field === "brNumber" ? b.toUpperCase() : b;
  }
  if (before.carDriver !== after.carDriver) out.car_driver = after.carDriver;
  return out;
}

export async function saveMySafety(client: SupabaseClient, details: Record<string, string | boolean>): Promise<void> {
  const { error } = await client.rpc("save_my_safety", { p_details: details });
  if (error) throw error;
}

/** Whether the database has safety details yet (the account page’s My safety details link hides until it does). */
export async function hasSafetyDetails(client: SupabaseClient): Promise<boolean> {
  const { data: session } = await client.auth.getSession();
  const id = session.session?.user.id;
  if (!id) return false;
  const { error } = await client.rpc("safety_details", { p_users: [id] });
  return !error;
}
