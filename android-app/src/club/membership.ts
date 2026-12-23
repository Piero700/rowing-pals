import { loadClubDetails, loadClubMembers, type ClubDetails, type ClubPerson } from "@web/coach/club/clubService";
import { clubRoleLabel, type ClubRole } from "@web/coach/rules/clubRole";
import { capitalised } from "@/lib/format";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer, forgetViewer } from "@/lib/viewer";

export type ClubName = { id: string; name: string; is_verified?: boolean | null };
export type JoinRequest = { club: ClubName; isDeclined: boolean };
export type Membership = { me: string; role: ClubRole; club: ClubDetails | null; members: ClubPerson[]; request: JoinRequest | null; invitations: ClubName[] };

/** Always read afresh: these screens are where membership changes. */
export async function loadMembership(): Promise<Membership> {
  forgetViewer();
  const client = getSupabase();
  const { userId: me, clubId, clubRole: role } = await currentViewer();
  if (clubId) {
    const [club, members] = await Promise.all([loadClubDetails(client, clubId), loadClubMembers(client, clubId)]);
    return { me, role, club, members, request: null, invitations: [] };
  }
  const [requests, invites] = await Promise.all([
    client.from("club_join_requests").select("*, clubs(*)").eq("user_id", me).then((answer) => rowsOf<{ status: string | null; clubs: ClubName }[]>(answer)),
    client.from("club_invites").select("clubs(*)").eq("user_id", me).eq("status", "pending").then((answer) => rowsOf<{ clubs: ClubName }[]>(answer)),
  ]);
  const request = requests[0];
  return { me, role, club: null, members: [], request: request ? { club: request.clubs, isDeclined: request.status === "declined" } : null, invitations: invites.map((row) => row.clubs) };
}

/** Tells every screen that this person's club, or their place in it, isn't what it was. */
export function clubChanged(): void {
  forgetViewer();
  tellPosts({ kind: "clubChanged" });
}

export const levelOf = (person: ClubPerson): string => (person.isRower ? capitalised(person.category) : "Doesn’t row");
/** "Admin · Coach · Senior" */
export const coachLine = (person: ClubPerson): string =>
  [person.role === "member" ? null : clubRoleLabel(person.role), "Coach", person.isRower ? capitalised(person.category) : "doesn’t row"].filter(Boolean).join(" · ");
export const crewLine = (person: ClubPerson): string => [person.role === "member" ? null : clubRoleLabel(person.role), capitalised(person.category)].filter(Boolean).join(" · ");
/** "3 rowers · Ana, Ben and Cat" */
export function squadLine(names: readonly string[]): string {
  const head = `${names.length} rower${names.length === 1 ? "" : "s"}`;
  if (names.length === 0) return head;
  const sorted = [...names].sort((a, b) => a.localeCompare(b));
  if (sorted.length > 3) return `${head} · ${sorted.slice(0, 3).join(", ")} and ${sorted.length - 3} more`;
  return `${head} · ${sorted.length === 1 ? sorted[0] : `${sorted.slice(0, -1).join(", ")} and ${sorted[sorted.length - 1]}`}`;
}
