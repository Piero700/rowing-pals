import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import {
  clubInviteCode, clubNameIsFree, createClub, createSquad, deleteClub, deleteSquad, inviteRower, leaveClub, loadClubMembers, loadSquads,
  removeClubMember, renameSquad, respondToJoinRequest, searchRowers, setClubCoach, setClubRole, setSquadMembers, transferClubOwnership, withdrawInvitation,
} from "./clubService";

const clientWith = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as unknown as SupabaseClient;

test("createClubSendsDatabaseParameters", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: "club-1", error: null });
  const id = await createClub(clientWith(rpc), { name: "Tyne RC", description: "d", location: "Newcastle", policy: "approval", focus: "All rowing" });
  expect(id).toBe("club-1");
  expect(rpc).toHaveBeenCalledWith("create_club", {
    p_name: "Tyne RC", p_description: "d", p_location: "Newcastle", p_policy: "approval", p_focus: "All rowing",
  });
});

test("createClubThrowsDatabaseError", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "Hand over your club first." } });
  await expect(createClub(clientWith(rpc), { name: "A", description: "", location: "", policy: "open", focus: "All rowing" }))
    .rejects.toMatchObject({ message: "Hand over your club first." });
});

test("clubNameIsFreeSendsExcept", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
  expect(await clubNameIsFree(clientWith(rpc), "Tyne RC", "c-1")).toBe(false);
  expect(rpc).toHaveBeenCalledWith("club_name_is_free", { p_name: "Tyne RC", p_except: "c-1" });
});

// MARK: - Members, invitations and squads

type Chain = Record<string, ReturnType<typeof vi.fn>>;
/** A query builder where every step returns itself and awaiting it gives `result`. */
function query(result: { data: unknown; error: unknown }): Chain & PromiseLike<unknown> {
  const chain: Chain = {};
  for (const m of ["select", "eq", "neq", "or", "ilike", "order", "limit"]) chain[m] = vi.fn(() => chain);
  chain.single = vi.fn().mockResolvedValue(result);
  (chain as unknown as PromiseLike<unknown>).then = ((ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok)) as never;
  return chain as Chain & PromiseLike<unknown>;
}

describe("members and squads service", () => {
  it("membersListOwnerFirstThenByNameWithinARole", async () => {
    const rows = [
      { id: "1", display_name: "Zed", club_role: "member", category: "senior", is_coach: false, is_rower: true, club_joined_at: null },
      { id: "2", display_name: "amy", club_role: "member", category: "novice", is_coach: null, is_rower: null, club_joined_at: null },
      { id: "3", display_name: "Boss", club_role: "owner", category: "senior", is_coach: true, is_rower: true, club_joined_at: null },
    ];
    const from = vi.fn(() => query({ data: rows, error: null }));
    const people = await loadClubMembers({ from } as unknown as SupabaseClient, "c-1");
    expect(people.map((p) => p.displayName)).toEqual(["Boss", "amy", "Zed"]);
    // A column the database leaves empty reads as the iPhone reads it: not a coach, does row.
    expect(people[1]).toMatchObject({ isCoach: false, isRower: true, role: "member" });
  });

  it("everyChangeCallsTheDatabaseFunctionTheIPhoneCalls", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const c = clientWith(rpc);
    await respondToJoinRequest(c, "u", true);
    await inviteRower(c, "u");
    await withdrawInvitation(c, "u");
    await setClubRole(c, "u", "admin");
    await setClubCoach(c, "u", true);
    await removeClubMember(c, "u");
    await transferClubOwnership(c, "u");
    await deleteClub(c);
    await leaveClub(c);
    expect(rpc.mock.calls).toEqual([
      ["respond_join_request", { p_user: "u", p_accept: true }],
      ["invite_rower", { p_user: "u" }],
      ["withdraw_club_invite", { p_user: "u" }],
      ["set_club_role", { p_user: "u", p_role: "admin" }],
      ["set_club_coach", { p_user: "u", p_on: true }],
      ["remove_club_member", { p_user: "u" }],
      ["transfer_club_ownership", { p_user: "u" }],
      ["delete_club", undefined],
      ["leave_club", undefined],
    ]);
  });

  it("newInviteCodeAsksForARegeneratedOne", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "ABCD1234", error: null });
    expect(await clubInviteCode(clientWith(rpc))).toBe("ABCD1234");
    await clubInviteCode(clientWith(rpc), true);
    expect(rpc.mock.calls).toEqual([["club_invite_code", { p_new: false }], ["club_invite_code", { p_new: true }]]);
  });

  it("databaseErrorsThrowAsTheyCome", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "You can’t remove them." } });
    await expect(removeClubMember(clientWith(rpc), "u")).rejects.toMatchObject({ message: "You can’t remove them." });
  });

  it("squadsComeAlphabeticalWithTheirMembers", async () => {
    const rows = [
      { id: "s2", name: "novices", squad_members: [] },
      { id: "s1", name: "Seniors", squad_members: [{ user_id: "a" }, { user_id: "b" }] },
    ];
    const from = vi.fn(() => query({ data: rows, error: null }));
    expect(await loadSquads({ from } as unknown as SupabaseClient, "c-1")).toEqual([
      { id: "s2", name: "novices", memberIds: [] },
      { id: "s1", name: "Seniors", memberIds: ["a", "b"] },
    ]);
  });

  it("squadChangesUseTheSquadFunctions", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "s-9", error: null });
    const c = clientWith(rpc);
    expect(await createSquad(c, "Juniors")).toBe("s-9");
    await renameSquad(c, "s-9", "Under 18");
    await setSquadMembers(c, "s-9", ["a"]);
    await deleteSquad(c, "s-9");
    expect(rpc.mock.calls).toEqual([
      ["create_squad", { p_name: "Juniors" }],
      ["rename_squad", { p_squad: "s-9", p_name: "Under 18" }],
      ["set_squad_members", { p_squad: "s-9", p_users: ["a"] }],
      ["delete_squad", { p_squad: "s-9" }],
    ]);
  });

  it("searchHidesYouAndAnyoneOnEitherSideOfABlock", async () => {
    const found = [
      { id: "a", display_name: "Ann", clubs: { name: "Tyne RC", is_verified: true } },
      { id: "b", display_name: "Bea", clubs: null },
      { id: "c", display_name: "Cat", clubs: null },
    ];
    const profiles = query({ data: found, error: null });
    const blocks = query({ data: [{ blocker_id: "c", blocked_id: "me" }], error: null });
    const from = vi.fn((table: string) => (table === "profiles" ? profiles : blocks));
    const result = await searchRowers({ from } as unknown as SupabaseClient, "  a,(b)  ", "me");
    expect(result).toEqual([
      { id: "a", displayName: "Ann", clubName: "Tyne RC", clubIsVerified: true },
      { id: "b", displayName: "Bea", clubName: null, clubIsVerified: false },
    ]);
    expect(profiles.neq).toHaveBeenCalledWith("id", "me");
    // The characters PostgREST's filter syntax uses are taken out of what's typed.
    expect(profiles.or).toHaveBeenCalledWith("display_name.ilike.%ab%,username.ilike.%ab%");
    expect(profiles.limit).toHaveBeenCalledWith(40);
  });

  it("searchFailsWhenTheBlocksCantBeRead", async () => {
    const profiles = query({ data: [{ id: "a", display_name: "Ann", clubs: null }], error: null });
    const blocks = query({ data: null, error: { message: "permission denied" } });
    const from = vi.fn((table: string) => (table === "profiles" ? profiles : blocks));
    await expect(searchRowers({ from } as unknown as SupabaseClient, "ann", "me")).rejects.toThrow("permission denied");
  });

  it("searchFallsBackToNamesBeforeTheUsernamesMigration", async () => {
    const failing = query({ data: null, error: { message: "column profiles.username does not exist" } });
    const working = query({ data: [{ id: "a", display_name: "Ann", clubs: null }], error: null });
    const from = vi.fn().mockReturnValueOnce(failing).mockReturnValueOnce(working).mockReturnValue(query({ data: [], error: null }));
    const result = await searchRowers({ from } as unknown as SupabaseClient, "ann", "me");
    expect(result.map((r) => r.displayName)).toEqual(["Ann"]);
    expect(working.ilike).toHaveBeenCalledWith("display_name", "%ann%");
  });
});
