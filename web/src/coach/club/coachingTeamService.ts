import type { SupabaseClient } from "@supabase/supabase-js";

// Squad coaches and assigned follow-ups (decision 125, spec section 9). Web-only data: the iPhone doesn't read it.
// Tables and functions come from docs/migrations/2026-12-14-squad-coaches-and-follow-ups.sql. Until that has run,
// the loads give empty maps (so the pages still open) and the writes say the database needs updating.

/** One Needs doing line assigned to a coach. */
export interface FollowUpAssignment {
  coachId: string;
  assignedAt: Date;
}

interface DatabaseError {
  code?: unknown;
  message?: unknown;
}

/** Postgres "undefined table", and PostgREST's "could not find the table in the schema cache". */
export const missingTableCodes = new Set(["42P01", "PGRST205"]);
/** PostgREST's "could not find the function", and Postgres "undefined function". */
const missingFunctionCodes = new Set(["PGRST202", "42883"]);

const needsUpdate = "This needs the latest database update. Ask the club owner to run it.";

export const codeOf = (error: unknown) => (error as DatabaseError | null)?.code;

export function failure(error: unknown): Error {
  if (error instanceof Error) return error;
  const text = (error as DatabaseError | null)?.message;
  return new Error(typeof text === "string" ? text : "Something went wrong.");
}

export async function call(client: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await client.rpc(fn, args);
  if (!error) return;
  if (missingFunctionCodes.has(codeOf(error) as string)) throw new Error(needsUpdate);
  throw failure(error);
}

/** Which coaches look after each of the club's squads: squad id → coach ids. */
export async function loadSquadCoaches(client: SupabaseClient, clubId: string): Promise<Map<string, string[]>> {
  const { data, error } = await client
    .from("squad_coaches")
    .select("squad_id, coach_id, squads!inner(club_id)")
    .eq("squads.club_id", clubId);
  const map = new Map<string, string[]>();
  if (error) {
    if (missingTableCodes.has(codeOf(error) as string)) return map;
    throw failure(error);
  }
  for (const row of (data ?? []) as { squad_id: string; coach_id: string }[]) {
    const coaches = map.get(row.squad_id);
    if (coaches) coaches.push(row.coach_id);
    else map.set(row.squad_id, [row.coach_id]);
  }
  return map;
}

/** Replaces a squad's coaches (owner and co-owners only); an empty list clears them. */
export const setSquadCoaches = (client: SupabaseClient, squadId: string, coachIds: string[]): Promise<void> =>
  call(client, "set_squad_coaches", { p_squad_id: squadId, p_coach_ids: coachIds });

/** The club's assigned follow-ups: Needs doing item key → who has it and since when. */
export async function loadFollowUps(client: SupabaseClient, clubId: string): Promise<Map<string, FollowUpAssignment>> {
  const { data, error } = await client
    .from("follow_up_assignments")
    .select("item_key, coach_id, assigned_at")
    .eq("club_id", clubId);
  const map = new Map<string, FollowUpAssignment>();
  if (error) {
    if (missingTableCodes.has(codeOf(error) as string)) return map;
    throw failure(error);
  }
  for (const row of (data ?? []) as { item_key: string; coach_id: string; assigned_at: string | null }[]) {
    if (typeof row.assigned_at !== "string") continue;
    const assignedAt = new Date(row.assigned_at);
    if (Number.isNaN(assignedAt.getTime())) continue;
    map.set(row.item_key, { coachId: row.coach_id, assignedAt });
  }
  return map;
}

/** Assigns a Needs doing line to a coach (owner and co-owners only), replacing any earlier assignment. */
export const assignFollowUp = (client: SupabaseClient, clubId: string, itemKey: string, coachId: string): Promise<void> =>
  call(client, "assign_follow_up", { p_club_id: clubId, p_item_key: itemKey, p_coach_id: coachId });

/** Clears an assignment (owner, co-owners or the assignee); nothing happens if there is none. */
export const clearFollowUp = (client: SupabaseClient, clubId: string, itemKey: string): Promise<void> =>
  call(client, "clear_follow_up", { p_club_id: clubId, p_item_key: itemKey });
