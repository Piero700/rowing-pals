import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClubRole } from "@web/setup/setupService";
import { rowsOf } from "@/lib/supabase";

export type JoinPolicy = "open" | "approval" | "invite";
export const POLICY_NAMES: Record<JoinPolicy, string> = { open: "Open membership", approval: "Approval required", invite: "Invitation only" };
export type FoundClub = { id: string; name: string; location: string | null; policy: JoinPolicy; isVerified: boolean; members: number };
export type ClubCoach = { id: string; name: string; detail: string };

export async function findClubs(client: SupabaseClient, text: string): Promise<FoundClub[]> {
  const query = client.from("clubs").select("*, profiles(count)");
  const pattern = `%${text.replace(/[\\%_]/g, "\\$&")}%`;
  const answer = text ? await query.ilike("name", pattern).order("name") : await query.order("name").limit(20);
  type Row = { id: string; name: string; location: string | null; join_policy: JoinPolicy | null; is_verified: boolean | null; profiles: { count: number }[] };
  return rowsOf<Row[]>(answer).map((row) => ({
    id: row.id, name: row.name, location: row.location || null, policy: row.join_policy ?? "open", isVerified: row.is_verified === true, members: row.profiles[0]?.count ?? 0,
  }));
}

export const ROLE_NAMES: Record<ClubRole, string> = { member: "Member", admin: "Admin", co_owner: "Co-owner", owner: "Owner" };
const RANK: ClubRole[] = ["member", "admin", "co_owner", "owner"];

/** The people who will see a new member's training. */
export async function coachesOf(client: SupabaseClient, clubId: string): Promise<ClubCoach[]> {
  type Row = { id: string; display_name: string; club_role: ClubRole | null; category: string; is_rower: boolean | null };
  const rows = rowsOf<Row[]>(await client.from("profiles").select("id, display_name, club_role, category, is_rower").eq("club_id", clubId).eq("is_coach", true));
  const role = (row: Row) => row.club_role ?? "member";
  return rows
    .sort((a, b) => RANK.indexOf(role(b)) - RANK.indexOf(role(a)) || a.display_name.localeCompare(b.display_name))
    .map((row) => ({
      id: row.id,
      name: row.display_name,
      detail: [role(row) === "member" ? null : ROLE_NAMES[role(row)], "Coach", row.is_rower === false ? "doesn’t row" : row.category === "novice" ? "Novice" : "Senior"].filter(Boolean).join(" · "),
    }));
}

/** "UEA Boat Club" is "UEA"; "City of Oxford" is "COO". */
export function crestOf(name: string): string {
  const words = name.split(" ").filter(Boolean);
  const first = words[0] ?? "";
  if (first.length >= 2 && first.length <= 4 && first === first.toUpperCase()) return first;
  return words.slice(0, 3).map((word) => [...word][0]).join("").toUpperCase();
}
