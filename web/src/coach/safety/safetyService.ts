// Reading and writing safety (decision 137; docs/migrations/2026-12-20-club-management.sql). Writes go only through the
// migration's functions; reads through its row rules. Until the migration has run, every read here answers null
// ("not there yet") instead of failing, so the new parts hide silently.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_RULES, type FeeRow, type FeeStatus, type RowerFee, type SafetyCategory, type SafetyDetails, type SafetyRule, type SafetyRules,
  type SafetyTest, type WaterFlag,
} from "./safetyRules";

type Json = Record<string, unknown>;
interface DbError { code?: string; message?: string }

/** A function, table or column the migration adds isn't there yet. */
const MISSING_CODES = new Set(["PGRST202", "42883", "42P01", "PGRST205", "42703", "PGRST204"]);

export const isMissing = (error: unknown): boolean => {
  const code = (error as DbError | null)?.code;
  return typeof code === "string" && MISSING_CODES.has(code);
};

export function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  const text = (error as DbError | null)?.message;
  return new Error(typeof text === "string" && text ? text : "Something went wrong.");
}

/** The database's message, for a save that was refused. */
export const message = (e: unknown): string => (e instanceof Error ? e.message : "");

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number => (typeof v === "number" ? v : 0);
const day = (v: unknown): string | null => (typeof v === "string" ? v.slice(0, 10) : null);

/** A function's answer; null when it isn't in the database yet. */
async function rpcOrNull(client: SupabaseClient, name: string, params: Json): Promise<unknown | null> {
  const { data, error } = await client.rpc(name, params);
  if (error) {
    if (isMissing(error)) return null;
    throw toError(error);
  }
  return data;
}

async function rpc(client: SupabaseClient, name: string, params: Json): Promise<unknown> {
  const { data, error } = await client.rpc(name, params);
  if (error) throw toError(error);
  return data;
}

type Page = PromiseLike<{ data: unknown[] | null; error: unknown }>;

/** Every row of a query, a thousand at a time; null when its table or column isn't there yet. */
async function allRows(page: (from: number, to: number) => Page): Promise<Json[] | null> {
  const rows: Json[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) {
      if (isMissing(error)) return null;
      throw toError(error);
    }
    const got = (data ?? []) as Json[];
    rows.push(...got);
    if (got.length < 1000) return rows;
  }
}

// MARK: - Who may

export interface SafetyAccess {
  /** Coaches, admins and the safety officer: read details, record tests, set the water flag. */
  canManage: boolean;
  /** Owner, co-owner or admin: sees what people owe. */
  isAdmin: boolean;
}

/** Null until the migration has run. */
export async function loadAccess(client: SupabaseClient, clubId: string): Promise<SafetyAccess | null> {
  const [manage, admin] = await Promise.all([
    rpcOrNull(client, "can_manage_safety", { p_club: clubId }),
    rpcOrNull(client, "is_club_admin", { p_club: clubId }),
  ]);
  if (manage === null || admin === null) return null;
  return { canManage: manage === true, isAdmin: admin === true };
}

// MARK: - Details

export function decodeDetails(r: Json): SafetyDetails {
  const updated = str(r.medical_updated_at);
  return {
    userId: String(r.user_id),
    emergencyName: str(r.emergency_name),
    emergencyPhone: str(r.emergency_phone),
    emergencyRelation: str(r.emergency_relation),
    medicalNotes: str(r.medical_notes),
    medicalUpdatedAt: updated ? new Date(updated) : null,
    brNumber: str(r.br_number),
    swimTestOn: day(r.swim_test_on),
    capsizeDrillOn: day(r.capsize_drill_on),
    launchDriver: r.launch_driver === true,
    carDriver: r.car_driver === true,
  };
}

/** Safety details for `users`, or for everyone in the club the caller may see (null). Medical notes are dropped unless
 * `withMedical`: a list never carries them. Null until the migration has run. */
export async function loadSafetyDetails(
  client: SupabaseClient, users: readonly string[] | null, withMedical = false,
): Promise<Map<string, SafetyDetails> | null> {
  // Asked for only on one rower's page: the database leaves medical notes out of everything else.
  const data = await rpcOrNull(client, "safety_details", {
    p_users: users === null ? null : [...users], ...(withMedical ? { p_with_medical: true } : {}),
  });
  if (data === null) return null;
  const out = new Map<string, SafetyDetails>();
  for (const r of (data as Json[] | null) ?? []) {
    const d = decodeDetails(r);
    out.set(d.userId, withMedical ? d : { ...d, medicalNotes: null, medicalUpdatedAt: null });
  }
  return out;
}

/** Record a swim test or capsize drill for many rowers on a day; null clears it. Returns how many were recorded. */
export async function recordSafetyTest(client: SupabaseClient, users: readonly string[], test: SafetyTest, on: string | null): Promise<number> {
  return Number(await rpc(client, "record_safety_test", { p_users: [...users], p_test: test, p_on: on }));
}

export async function setLaunchDriverAllowed(client: SupabaseClient, userId: string, on: boolean): Promise<void> {
  await rpc(client, "set_safety_launch_driver", { p_user: userId, p_on: on });
}

// MARK: - Rules

const rule = (r: Json): SafetyRule => ({
  needsSwimTest: r.needs_swim_test === true,
  needsCapsizeDrill: r.needs_capsize_drill === true,
  needsContact: r.needs_contact === true,
  needsBrToRace: r.needs_br_to_race === true,
  needsLaunchDriver: r.needs_launch_driver === true,
});

/** What each category needs; a category with no row has the defaults. Null until the migration has run. */
export async function loadSafetyRules(client: SupabaseClient, clubId: string): Promise<SafetyRules | null> {
  const rows = await allRows((a, b) =>
    client.from("club_safety_rules").select("category, needs_swim_test, needs_capsize_drill, needs_contact, needs_br_to_race, needs_launch_driver")
      .eq("club_id", clubId).order("category").range(a, b) as unknown as Page);
  if (rows === null) return null;
  const out: SafetyRules = { novice: { ...DEFAULT_RULES.novice }, senior: { ...DEFAULT_RULES.senior } };
  for (const r of rows) if (r.category === "novice" || r.category === "senior") out[r.category] = rule(r);
  return out;
}

export async function saveSafetyRules(client: SupabaseClient, category: SafetyCategory, r: SafetyRule): Promise<void> {
  await rpc(client, "save_safety_rules", {
    p_category: category, p_needs_swim_test: r.needsSwimTest, p_needs_capsize_drill: r.needsCapsizeDrill, p_needs_contact: r.needsContact,
    p_needs_br_to_race: r.needsBrToRace, p_needs_launch_driver: r.needsLaunchDriver,
  });
}

// MARK: - The water flag

export interface WaterFlagState {
  flag: WaterFlag | null;
  note: string | null;
  setAt: Date | null;
  setBy: string | null;
}

const asFlag = (v: unknown): WaterFlag | null => (v === "green" || v === "amber" || v === "red" ? v : null);

/** The club's water flag; null until the migration has run. */
export async function loadWaterFlag(client: SupabaseClient, clubId: string): Promise<WaterFlagState | null> {
  const { data, error } = await client.from("clubs").select("water_flag, water_note, water_set_at, water_set_by").eq("id", clubId).maybeSingle();
  if (error) {
    if (isMissing(error)) return null;
    throw toError(error);
  }
  const r = (data ?? {}) as Json;
  const at = str(r.water_set_at);
  return { flag: asFlag(r.water_flag), note: str(r.water_note), setAt: at ? new Date(at) : null, setBy: str(r.water_set_by) };
}

/** Green, amber or red with a short note; null takes it down. */
export async function setWaterFlag(client: SupabaseClient, flag: WaterFlag | null, note: string): Promise<void> {
  await rpc(client, "set_water_flag", { p_flag: flag, p_note: flag === null ? null : note.trim() || null });
}

/** Tells every water flag on screen to read it again. */
export const WATER_FLAG_EVENT = "rp:water-flag-changed";
export const waterFlagChanged = () => window.dispatchEvent(new CustomEvent(WATER_FLAG_EVENT));

// MARK: - Outings

/** Each outing's launch driver (null for nobody yet); null until the migration has run. */
export async function loadLaunchDrivers(client: SupabaseClient, practiceIds: readonly string[]): Promise<Map<string, string | null> | null> {
  const out = new Map<string, string | null>();
  for (let i = 0; i < practiceIds.length; i += 100) {
    const group = practiceIds.slice(i, i + 100);
    const rows = await allRows((a, b) => client.from("practices").select("id, launch_driver_id").in("id", group).order("id").range(a, b) as unknown as Page);
    if (rows === null) return null;
    for (const r of rows) out.set(String(r.id), str(r.launch_driver_id));
  }
  return out;
}

export async function setLaunchDriver(client: SupabaseClient, practiceId: string, userId: string | null): Promise<void> {
  await rpc(client, "set_launch_driver", { p_practice: practiceId, p_user: userId });
}

/** Names of club members, for people who aren't rowers (a coach can drive the launch). */
export async function loadNames(client: SupabaseClient, ids: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await client.from("profiles").select("id, display_name").in("id", ids.slice(i, i + 100));
    if (error) throw toError(error);
    for (const r of (data ?? []) as Json[]) out.set(String(r.id), str(r.display_name) ?? "");
  }
  return out;
}

// MARK: - Incidents

export interface IncidentReport {
  id: string;
  practiceId: string | null;
  happenedAt: Date;
  what: string;
  reportedBy: string | null;
  createdAt: Date;
}

/** The club's incident reports the caller may read, newest first; null until the migration has run. */
export async function loadIncidents(client: SupabaseClient, clubId: string): Promise<IncidentReport[] | null> {
  const rows = await allRows((a, b) =>
    client.from("incident_reports").select("id, practice_id, happened_at, what, reported_by, created_at").eq("club_id", clubId)
      .order("happened_at", { ascending: false }).order("id").range(a, b) as unknown as Page);
  if (rows === null) return null;
  return rows.map((r) => ({
    id: String(r.id), practiceId: str(r.practice_id), happenedAt: new Date(String(r.happened_at)), what: String(r.what ?? ""),
    reportedBy: str(r.reported_by), createdAt: new Date(String(r.created_at)),
  }));
}

export async function reportIncident(client: SupabaseClient, practiceId: string | null, happenedAt: Date, what: string): Promise<string> {
  return String(await rpc(client, "report_incident", { p_practice: practiceId, p_happened_at: happenedAt.toISOString(), p_what: what.trim() }));
}

/** The titles and days of the sessions incidents were reported from. */
export async function loadPracticeTitles(client: SupabaseClient, ids: readonly string[]): Promise<Map<string, { title: string | null; startsAt: Date }>> {
  const out = new Map<string, { title: string | null; startsAt: Date }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await client.from("practices").select("id, title, starts_at").in("id", ids.slice(i, i + 100));
    if (error) throw toError(error);
    for (const r of (data ?? []) as Json[]) out.set(String(r.id), { title: str(r.title), startsAt: new Date(String(r.starts_at)) });
  }
  return out;
}

// MARK: - Money (admins only)

const asStatus = (v: unknown): FeeStatus =>
  v === "says_paid" || v === "part_paid" || v === "paid" || v === "waived" || v === "declined" ? v : "owed";

/** Every fee row in the club, for the Owes column. Null until the migration has run. */
export async function loadClubFeeRows(client: SupabaseClient, clubId: string): Promise<FeeRow[] | null> {
  const rows = await allRows((a, b) =>
    client.from("fee_members").select("fee_id, user_id, status, amount_due_pence, amount_paid_pence, fees!inner(club_id)")
      .eq("fees.club_id", clubId).order("fee_id").order("user_id").range(a, b) as unknown as Page);
  if (rows === null) return null;
  return rows.map((r) => ({ userId: String(r.user_id), status: asStatus(r.status), dueP: num(r.amount_due_pence), paidP: num(r.amount_paid_pence) }));
}

/** One person's fees, newest due first, without ones they said no to. Null until the migration has run. */
export async function loadRowerFees(client: SupabaseClient, userId: string): Promise<RowerFee[] | null> {
  const rows = await allRows((a, b) =>
    client.from("fee_members").select("fee_id, status, amount_due_pence, amount_paid_pence, fees!inner(title, due_on)")
      .eq("user_id", userId).order("fee_id").range(a, b) as unknown as Page);
  if (rows === null) return null;
  return rows
    .map((r): RowerFee => {
      const fee = (Array.isArray(r.fees) ? r.fees[0] : r.fees) as Json | null;
      return {
        feeId: String(r.fee_id), title: str(fee?.title) ?? "Fee", status: asStatus(r.status), dueP: num(r.amount_due_pence), paidP: num(r.amount_paid_pence),
        dueOn: day(fee?.due_on),
      };
    })
    .filter((f) => f.status !== "declined")
    .sort((a, b) => (b.dueOn ?? "").localeCompare(a.dueOn ?? "") || a.title.localeCompare(b.title));
}
