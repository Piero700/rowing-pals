import type { SupabaseClient } from "@supabase/supabase-js";
import { ADULT_AGE, ageOn, isOldEnough, TOO_YOUNG_MESSAGE } from "@web/rules/age";
import { normalised, problem as usernameProblem } from "@web/rules/username";
import { setUsername } from "@web/setup/setupService";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer, forgetViewer } from "@/lib/viewer";

export type Details = {
  name: string; username: string; isRower: boolean; gender: "M" | "F"; level: "novice" | "senior"; side: string | null;
  /** Typed: kilometres and kilograms, with a full stop or a comma. */
  target: string; weight: string; birthDate: string | null; guardianAgrees: boolean;
};
export type MyDetails = { id: string; isPrivate: boolean; details: Details };

const MOST_TARGET_KM = 500;
const WEIGHTS = { least: 25, most: 250 };
const numberIn = (text: string): number | null => {
  const plain = text.trim().replace(",", ".");
  return /^\d+(\.\d*)?$/.test(plain) ? Number(plain) : null;
};
/** An empty target is no target. */
export const targetMetres = (text: string): number | null => {
  const km = text.trim() === "" ? 0 : numberIn(text);
  return km !== null && km <= MOST_TARGET_KM ? Math.round(km * 1000) : null;
};
export const isJunior = (birthDate: string | null, today = new Date()): boolean => birthDate !== null && ageOn(birthDate, today) < ADULT_AGE;

/** What has to be put right before saving, by field. */
export function problemsIn(details: Details, today = new Date()): { target?: string; weight?: string; birthDate?: string } {
  const weight = numberIn(details.weight);
  return {
    ...(details.isRower && targetMetres(details.target) === null ? { target: "Enter a weekly target between 0 and 500 km." } : {}),
    ...(details.isRower && details.weight.trim() !== "" && (weight === null || weight < WEIGHTS.least || weight > WEIGHTS.most) ? { weight: "Enter a weight between 25 and 250 kg." } : {}),
    ...(details.birthDate && !isOldEnough(details.birthDate, today) ? { birthDate: TOO_YOUNG_MESSAGE } : {}),
  };
}
export const canSave = (details: Details, before: Details): boolean =>
  JSON.stringify(details) !== JSON.stringify(before) && details.name.trim() !== "" && Object.keys(problemsIn(details)).length === 0
  && (normalised(details.username) === before.username || usernameProblem(details.username) === null);

const kilometres = (metres: number) => String(Math.round(metres / 100) / 10);
const kilograms = (kg: number) => String(Math.round(kg * 10) / 10);

export async function loadMine(): Promise<MyDetails> {
  const client = getSupabase();
  const { userId } = await currentViewer();
  type Row = { display_name: string; username: string | null; is_rower: boolean | null; gender: "M" | "F" | null; category: "novice" | "senior"; side: string | null; weekly_target_m: number | null; is_private: boolean };
  type Private = { birth_date: string | null; weight_kg: number | null; guardian_agrees_weight: boolean | null };
  const [row, [hidden]] = await Promise.all([
    client.from("profiles").select("*").eq("id", userId).single().then((answer) => rowsOf<Row>(answer)),
    client.from("athlete_private").select("birth_date, weight_kg, guardian_agrees_weight").eq("user_id", userId).then((answer) => rowsOf<Private[]>(answer)),
  ]);
  return {
    id: userId, isPrivate: row.is_private,
    details: {
      name: row.display_name, username: row.username ?? "", isRower: row.is_rower !== false, gender: row.gender ?? "M", level: row.category, side: row.side, target: kilometres(row.weekly_target_m ?? 0),
      weight: hidden?.weight_kg == null ? "" : kilograms(hidden.weight_kg), birthDate: hidden?.birth_date ?? null, guardianAgrees: hidden?.guardian_agrees_weight === true,
    },
  };
}

async function update(client: SupabaseClient, id: string, values: Record<string, unknown>): Promise<void> {
  // An update that reaches no row says nothing by itself, so ask for the row back.
  const rows = rowsOf<unknown[]>(await client.from("profiles").update(values).eq("id", id).select("id"));
  if (rows.length === 0) throw new Error("Nothing was saved. Try signing out and back in.");
}

/** Saves what changed. The username goes first, as someone else may have taken it. */
export async function saveMine(id: string, details: Details, before: Details): Promise<void> {
  const client = getSupabase();
  if (normalised(details.username) !== before.username) await setUsername(client, details.username);
  await update(client, id, {
    display_name: details.name.trim(), gender: details.gender, category: details.level, is_rower: details.isRower, ...(details.isRower && details.side ? { side: details.side } : {}),
    ...(details.isRower && details.target !== before.target ? { weekly_target_m: targetMetres(details.target) } : {}),
  });
  const agrees = isJunior(details.birthDate) && details.guardianAgrees;
  if (details.birthDate !== before.birthDate || details.weight !== before.weight || agrees !== before.guardianAgrees) {
    rowsOf(await client.from("athlete_private").upsert({ user_id: id, birth_date: details.birthDate, weight_kg: numberIn(details.weight), guardian_agrees_weight: agrees }, { onConflict: "user_id" }));
  }
  forgetViewer();
}

export const setPrivate = (id: string, isPrivate: boolean): Promise<void> => update(getSupabase(), id, { is_private: isPrivate });

export type Decision = "approve" | "decline" | "remove";
export type VerificationRequest = {
  club_id: string; club_name: string; location: string | null; member_count: number; requested_by_name: string | null; requested_by_username: string | null; message: string | null;
  status: "pending" | "approved" | "declined" | "none"; is_verified: boolean; created_at: string; decided_at: string | null;
};
/** Whether this person runs Rowing Pals itself. */
export const isAppAdmin = async (): Promise<boolean> => (await getSupabase().rpc("is_app_admin")).data === true;
export const loadVerifications = async (): Promise<VerificationRequest[]> => rowsOf(await getSupabase().rpc("admin_club_verifications"));
export async function decideVerification(clubId: string, decision: Decision): Promise<void> {
  rowsOf(await getSupabase().rpc("admin_decide_club_verification", { p_club: clubId, p_decision: decision }));
}
