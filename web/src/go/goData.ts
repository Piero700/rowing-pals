import type { SupabaseClient } from "@supabase/supabase-js";
import { dayDate, dayLabel, dayText } from "../coach/rules/calendarRules";

export type Row = Record<string, unknown>;

/** A function, table or column the database doesn't have yet: decision 137's migration hasn't run there, so the new
 * parts hide silently (as Phase 3 did). */
const MISSING = new Set(["PGRST202", "42883", "42P01", "PGRST205", "42703", "PGRST204"]);
export function isMissing(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && MISSING.has(code);
}

/** The signed-in rower: their club, category (what the safety rules go by) and whether they row. */
export interface Me {
  id: string;
  clubId: string | null;
  category: "novice" | "senior";
  isRower: boolean;
}

export async function loadMe(client: SupabaseClient): Promise<Me> {
  const session = await client.auth.getSession();
  if (session.error) throw session.error;
  const id = session.data.session?.user.id;
  if (!id) throw new Error("Not signed in.");
  const { data, error } = await client.from("profiles").select("club_id, category, is_rower").eq("id", id).single();
  if (error) throw error;
  const row = data as Row;
  return {
    id,
    clubId: (row.club_id as string | null) ?? null,
    category: row.category === "senior" ? "senior" : "novice",
    isRower: row.is_rower !== false,
  };
}

/** Today as "YYYY-MM-DD" in the rower's own calendar. */
export const todayKey = (now: Date = new Date()): string => dayText(now);

/** "Fri 11 Dec" for a "YYYY-MM-DD" day. */
export const dayName = (day: string): string => dayLabel(dayDate(day));

/** Display names by id (profiles are readable by everyone signed in). Never stops a page: unknown ids are left out. */
export async function namesOf(client: SupabaseClient, ids: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return {};
  const { data, error } = await client.from("profiles").select("id, display_name").in("id", unique);
  if (error) return {};
  return Object.fromEntries(((data ?? []) as Row[]).map((r) => [r.id as string, (r.display_name as string | null) ?? ""]));
}

/** "Ann" from "Ann Lee". */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;
