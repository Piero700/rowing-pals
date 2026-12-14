import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import { applyForVerification, createClubTest, deleteClubTest, updateClub, verificationStatus } from "./clubService";
import { canSetChallenges, deleteChallenge, loadStandings, saveChallenge } from "./challengeService";

const clientWith = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as unknown as SupabaseClient;
const ok = (data: unknown = null) => vi.fn().mockResolvedValue({ data, error: null });
const fields = { kind: "target" as const, title: "  100km in November ", targetM: 100_000, squadIds: ["s-1", "s-2"], startsOn: "2026-11-01", endsOn: "2026-11-30" };

test("saveChallengeSendsATargetWithNoSquads", async () => {
  const rpc = ok("ch-1");
  expect(await saveChallenge(clientWith(rpc), null, fields)).toBe("ch-1");
  expect(rpc).toHaveBeenCalledWith("save_challenge", { p_id: null, p_kind: "target", p_title: "100km in November", p_target_m: 100_000, p_squads: [], p_starts: "2026-11-01", p_ends: "2026-11-30" });
});

test("saveChallengeSendsSquadsWithNoMetresAndKeepsTheId", async () => {
  const rpc = ok("ch-1");
  await saveChallenge(clientWith(rpc), "ch-1", { ...fields, kind: "squads" });
  expect(rpc).toHaveBeenCalledWith("save_challenge", { p_id: "ch-1", p_kind: "squads", p_title: "100km in November", p_target_m: null, p_squads: ["s-1", "s-2"], p_starts: "2026-11-01", p_ends: "2026-11-30" });
});

test("saveChallengeShowsTheDatabasesMessage", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "Choose at least two squads." } });
  await expect(saveChallenge(clientWith(rpc), null, fields)).rejects.toMatchObject({ message: "Choose at least two squads." });
});

test("deleteStandingsAndCanSetUseTheirFunctions", async () => {
  const rpc = ok();
  await deleteChallenge(clientWith(rpc), "ch-1");
  expect(rpc).toHaveBeenCalledWith("delete_challenge", { p_id: "ch-1" });
  const standings = ok([{ user_id: "u-1", display_name: "Sam", metres: null, squad_ids: null }]);
  expect(await loadStandings(clientWith(standings), "ch-1")).toEqual([{ userId: "u-1", displayName: "Sam", metres: 0, squadIds: [] }]);
  expect(standings).toHaveBeenCalledWith("challenge_standings", { p_challenge: "ch-1" });
  const can = ok(true);
  expect(await canSetChallenges(clientWith(can), "c-1")).toBe(true);
  expect(can).toHaveBeenCalledWith("can_set_challenges", { p_club: "c-1" });
  expect(await canSetChallenges(clientWith(vi.fn().mockResolvedValue({ data: null, error: { message: "no" } })), "c-1")).toBe(false);
});

test("updateClubTidiesTheNameAndSendsEveryField", async () => {
  const rpc = ok();
  await updateClub(clientWith(rpc), { name: "  Tyne  RC ", description: "d", location: "l", policy: "invite", focus: "Indoor rowing" });
  expect(rpc).toHaveBeenCalledWith("update_club", { p_name: "Tyne RC", p_description: "d", p_location: "l", p_policy: "invite", p_focus: "Indoor rowing" });
});

test("verificationReadsTheStatusAndSendsTheNote", async () => {
  expect(await verificationStatus(clientWith(ok("pending")))).toBe("pending");
  expect(await verificationStatus(clientWith(ok(null)))).toBe("none");
  const rpc = ok("pending");
  await applyForVerification(clientWith(rpc), "our site");
  expect(rpc).toHaveBeenCalledWith("apply_for_club_verification", { p_message: "our site" });
});

test("clubTestsAlwaysSendBothKeys", async () => {
  const rpc = ok("t-1");
  await createClubTest(clientWith(rpc), 750, null);
  expect(rpc).toHaveBeenLastCalledWith("create_club_test", { p_distance_m: 750, p_duration_ms: null });
  await createClubTest(clientWith(rpc), null, 90);
  expect(rpc).toHaveBeenLastCalledWith("create_club_test", { p_distance_m: null, p_duration_ms: 90_000 });
  await deleteClubTest(clientWith(rpc), "t-1");
  expect(rpc).toHaveBeenLastCalledWith("delete_club_test", { p_test: "t-1" });
});
