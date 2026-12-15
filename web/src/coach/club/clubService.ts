import type { SupabaseClient } from "@supabase/supabase-js";
import { normalised as normalisedUsername } from "../../rules/username";
import { clubFocusFromDatabase, clubRoleFromDatabase, clubRoleRank, type ClubRole } from "../rules/clubRole";
import { tidied } from "../rules/clubNameRules";

export type JoinPolicy = "open" | "approval" | "invite";

/** The choices of the create form (ClubJoinPolicy.choiceLabel on the iPhone). */
export const joinPolicyChoices: { value: JoinPolicy; label: string }[] = [
  { value: "open", label: "Anyone can join" },
  { value: "approval", label: "Request approval" },
  { value: "invite", label: "Invitation only" },
];

/** ClubFocus on the iPhone; the raw values are what the database stores. */
export const clubFocusChoices = ["All rowing", "Indoor rowing", "University crew"] as const;

export interface NewClub {
  name: string;
  description: string;
  location: string;
  policy: JoinPolicy;
  focus: string;
}

/** Creates the club and makes the caller its owner; returns the new club's id. */
export async function createClub(client: SupabaseClient, c: NewClub): Promise<string> {
  const { data, error } = await client.rpc("create_club", {
    p_name: c.name,
    p_description: c.description,
    p_location: c.location,
    p_policy: c.policy,
    p_focus: c.focus,
  });
  if (error) throw error;
  return data as string;
}

/** Whether no other club has this name, ignoring capitals and spaces. */
export async function clubNameIsFree(client: SupabaseClient, name: string, except?: string): Promise<boolean> {
  const { data, error } = await client.rpc("club_name_is_free", { p_name: name, p_except: except ?? null });
  if (error) throw error;
  return data === true;
}

/** The note under the form for the chosen "Who can join" (policyNote in ClubFormView.swift). */
export function policyNote(policy: JoinPolicy): string {
  switch (policy) {
    case "open":
      return "Anyone can join straight away. Owners can appoint admins or co-owners to help run the club.";
    case "approval":
      return "Rowers ask to join; admins, co-owners and the owner accept or decline.";
    case "invite":
      return "Only rowers you invite, or who have the club’s code, can join.";
  }
}

// MARK: - Members, requests, invitations (ClubService.swift; ManageClubViewModel)

const personColumns = "id, display_name, club_role, category, is_coach, is_rower, club_joined_at";

/** A rower on a club's member, request or invite list (ClubService.Person). */
export interface ClubPerson {
  id: string;
  displayName: string;
  role: ClubRole;
  category: string;
  /** Coaches the club (decision 39). */
  isCoach: boolean;
  /** False for a coach-only account. */
  isRower: boolean;
  /** An ISO timestamp; null for anyone who joined before it was recorded. */
  clubJoinedAt: string | null;
}

/** Someone a club has invited, and whether they've turned it down (decision 26). */
export interface ClubInvitation {
  person: ClubPerson;
  isDeclined: boolean;
}

interface PersonRow {
  id: string;
  display_name: string;
  club_role: string | null;
  category: string;
  is_coach: boolean | null;
  is_rower: boolean | null;
  club_joined_at: string | null;
}

const toPerson = (r: PersonRow): ClubPerson => ({
  id: r.id,
  displayName: r.display_name,
  role: clubRoleFromDatabase(r.club_role),
  category: r.category,
  isCoach: r.is_coach ?? false,
  isRower: r.is_rower ?? true,
  clubJoinedAt: r.club_joined_at ?? null,
});

const byName = (a: string, b: string) => a.localeCompare(b, "en-GB", { sensitivity: "base" });

/** The signed-in person's id and club role (ClubService.membership, the part Manage club needs). */
export async function loadMyClubRole(client: SupabaseClient): Promise<{ id: string; role: ClubRole }> {
  const { data: session, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  const id = session.session?.user.id;
  if (!id) throw new Error("Not signed in.");
  const { data, error } = await client.from("profiles").select("club_role").eq("id", id).single();
  if (error) throw error;
  return { id, role: clubRoleFromDatabase((data as { club_role: string | null } | null)?.club_role) };
}

/** Owner first, then co-owners, admins and members, each alphabetical (ClubService.members). */
export async function loadClubMembers(client: SupabaseClient, clubId: string): Promise<ClubPerson[]> {
  const { data, error } = await client.from("profiles").select(personColumns).eq("club_id", clubId);
  if (error) throw error;
  return ((data ?? []) as PersonRow[]).map(toPerson).sort((a, b) => (a.role !== b.role ? clubRoleRank(b.role) - clubRoleRank(a.role) : byName(a.displayName, b.displayName)));
}

/** Rowers waiting to join, oldest first. Admins and up only: the database hides them from everyone else. */
export async function loadJoinRequests(client: SupabaseClient, clubId: string): Promise<ClubPerson[]> {
  const { data, error } = await client
    .from("club_join_requests")
    .select(`created_at, profiles(${personColumns})`)
    .eq("club_id", clubId)
    .eq("status", "pending")
    .order("created_at");
  if (error) throw error;
  return ((data ?? []) as unknown as { profiles: PersonRow }[]).map((r) => toPerson(r.profiles));
}

/** Rowers the club has invited who haven't joined: waiting, or declined (decision 26). */
export async function loadInvitations(client: SupabaseClient, clubId: string): Promise<ClubInvitation[]> {
  const { data, error } = await client
    .from("club_invites")
    .select(`status, invitee:profiles!club_invites_user_id_fkey(${personColumns})`)
    .eq("club_id", clubId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as { status: string; invitee: PersonRow }[]).map((r) => ({ person: toPerson(r.invitee), isDeclined: r.status === "declined" }));
}

async function call(client: SupabaseClient, fn: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw error;
  return data;
}

export const respondToJoinRequest = (client: SupabaseClient, userId: string, accept: boolean) => call(client, "respond_join_request", { p_user: userId, p_accept: accept }).then(() => undefined);
export const inviteRower = (client: SupabaseClient, userId: string) => call(client, "invite_rower", { p_user: userId }).then(() => undefined);
export const withdrawInvitation = (client: SupabaseClient, userId: string) => call(client, "withdraw_club_invite", { p_user: userId }).then(() => undefined);
export const setClubRole = (client: SupabaseClient, userId: string, role: ClubRole) => call(client, "set_club_role", { p_user: userId, p_role: role }).then(() => undefined);
export const setClubCoach = (client: SupabaseClient, userId: string, on: boolean) => call(client, "set_club_coach", { p_user: userId, p_on: on }).then(() => undefined);
export const removeClubMember = (client: SupabaseClient, userId: string) => call(client, "remove_club_member", { p_user: userId }).then(() => undefined);
export const transferClubOwnership = (client: SupabaseClient, userId: string) => call(client, "transfer_club_ownership", { p_user: userId }).then(() => undefined);
export const deleteClub = (client: SupabaseClient) => call(client, "delete_club").then(() => undefined);
export const leaveClub = (client: SupabaseClient) => call(client, "leave_club").then(() => undefined);

/** The club's invite code, made on the first request; `regenerate` makes a new one and the old one stops working. */
export async function clubInviteCode(client: SupabaseClient, regenerate = false): Promise<string> {
  return (await call(client, "club_invite_code", { p_new: regenerate })) as string;
}

/** The words people are sent with the code (ManageClubView's ShareLink). */
export const inviteCodeMessage = (clubName: string, code: string) =>
  `Join ${clubName} on Rowing Pals: go to Your crew › Find a club to join › Have an invite code?, and enter ${code}.`;

/** A rower found by Invite a rower (PersonSummary on the iPhone). */
export interface FoundRower {
  id: string;
  displayName: string;
  clubName: string | null;
  clubIsVerified: boolean;
}

interface FoundRow {
  id: string;
  display_name: string;
  clubs: { name: string; is_verified?: boolean | null } | null;
}

const failure = (error: unknown): Error => {
  if (error instanceof Error) return error;
  const text = (error as { message?: unknown } | null)?.message;
  return new Error(typeof text === "string" ? text : "Couldn’t search.");
};

/** Name or @username search (FollowService.search): not you, and nobody on either side of a block; at most 40, by name.
 * Before the usernames migration there is no username column, so a failed search by both falls back to names only. */
export async function searchRowers(client: SupabaseClient, query: string, myId: string): Promise<FoundRower[]> {
  const trimmed = query.trim();
  async function request(byUsername: boolean): Promise<FoundRow[]> {
    let q = client.from("profiles").select("*, clubs(*)").neq("id", myId);
    if (trimmed !== "") {
      // Characters PostgREST's filter syntax uses would break the query; names don't need them.
      const safe = [...trimmed].filter((c) => !",()*%".includes(c)).join("");
      const handle = normalisedUsername(safe);
      q = byUsername ? q.or(`display_name.ilike.%${safe}%,username.ilike.%${handle}%`) : q.ilike("display_name", `%${safe}%`);
    }
    const { data, error } = await q.order("display_name", { ascending: true }).limit(40);
    if (error) throw error;
    return (data ?? []) as FoundRow[];
  }
  let found: FoundRow[];
  try {
    found = await request(true);
  } catch {
    found = await request(false);
  }
  const { data: blocks, error: blocksError } = await client.from("blocks").select("blocker_id, blocked_id");
  // Without the blocks the search could list someone on either side of one: fail rather than show them.
  if (blocksError) throw failure(blocksError);
  const hidden = new Set(((blocks ?? []) as { blocker_id: string; blocked_id: string }[]).flatMap((b) => [b.blocker_id, b.blocked_id]));
  return found
    .filter((r) => !hidden.has(r.id))
    .map((r) => ({ id: r.id, displayName: r.display_name, clubName: r.clubs?.name ?? null, clubIsVerified: r.clubs?.is_verified ?? false }));
}

// MARK: - Squads (CoachingService.swift; decision 39)

export interface ClubSquad {
  id: string;
  name: string;
  memberIds: string[];
}

/** The club's squads with their members, alphabetical. */
export async function loadSquads(client: SupabaseClient, clubId: string): Promise<ClubSquad[]> {
  const { data, error } = await client.from("squads").select("id, name, squad_members(user_id)").eq("club_id", clubId);
  if (error) throw error;
  return ((data ?? []) as unknown as { id: string; name: string; squad_members: { user_id: string }[] | null }[])
    .map((r) => ({ id: r.id, name: r.name, memberIds: (r.squad_members ?? []).map((m) => m.user_id) }))
    .sort((a, b) => byName(a.name, b.name));
}

/** Replaces the squad's members. */
export const setSquadMembers = (client: SupabaseClient, squadId: string, userIds: string[]) =>
  call(client, "set_squad_members", { p_squad: squadId, p_users: userIds }).then(() => undefined);

/** Creates an empty squad in the caller's club and returns its id; the members are set next (CoachingService.createSquad does both). */
export async function createSquad(client: SupabaseClient, name: string): Promise<string> {
  return (await call(client, "create_squad", { p_name: name })) as string;
}

export const renameSquad = (client: SupabaseClient, squadId: string, name: string) => call(client, "rename_squad", { p_squad: squadId, p_name: name }).then(() => undefined);
export const deleteSquad = (client: SupabaseClient, squadId: string) => call(client, "delete_squad", { p_squad: squadId }).then(() => undefined);

// MARK: - Club details and verification (ClubService.swift; decisions 25, 98)

/** The club's own row (Club.swift): what Edit club shows and changes. */
export interface ClubDetails {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  policy: JoinPolicy;
  focus: string;
  isVerified: boolean;
}

export async function loadClubDetails(client: SupabaseClient, clubId: string): Promise<ClubDetails> {
  const { data, error } = await client.from("clubs").select("*").eq("id", clubId).single();
  if (error) throw error;
  const r = data as { id: string; name: string; description: string | null; location: string | null; join_policy: string | null; focus: string | null; is_verified: boolean | null };
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? null,
    location: r.location ?? null,
    policy: joinPolicyChoices.find((c) => c.value === r.join_policy)?.value ?? "open",
    // A focus the app no longer offers reads as All rowing (Club.swift).
    focus: clubFocusFromDatabase(r.focus ?? "") ?? clubFocusChoices[0],
    isVerified: r.is_verified ?? false,
  };
}

/** Edit club: every field at once, as `update_club` takes them (co-owners and the owner). */
export const updateClub = (client: SupabaseClient, c: NewClub) =>
  call(client, "update_club", { p_name: tidied(c.name), p_description: c.description, p_location: c.location, p_policy: c.policy, p_focus: c.focus }).then(() => undefined);

export type Verification = "none" | "pending" | "declined" | "verified";

/** Where the caller's club stands on verification. */
export async function verificationStatus(client: SupabaseClient): Promise<Verification> {
  const raw = await call(client, "club_verification_status");
  return (["none", "pending", "declined", "verified"] as const).find((v) => v === raw) ?? "none";
}

/** The owner asks for the verified tag, with an optional note (at most 500 characters) for whoever checks it. */
export const applyForVerification = (client: SupabaseClient, message: string) =>
  call(client, "apply_for_club_verification", { p_message: message }).then(() => undefined);

// MARK: - Club tests (ClubTestService.swift; decision 28)

/** Exactly one of `distanceM` or `seconds`; both keys are always sent, one of them null. Returns the new test's id. */
export async function createClubTest(client: SupabaseClient, distanceM: number | null, seconds: number | null): Promise<string> {
  return (await call(client, "create_club_test", { p_distance_m: distanceM, p_duration_ms: seconds === null ? null : seconds * 1000 })) as string;
}

/** Deletes the test and every result posted to it. */
export const deleteClubTest = (client: SupabaseClient, testId: string) => call(client, "delete_club_test", { p_test: testId }).then(() => undefined);
