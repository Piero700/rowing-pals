import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import { assignFollowUp, clearFollowUp, loadFollowUps, loadSquadCoaches, setSquadCoaches } from "./coachingTeamService";

type Chain = Record<string, ReturnType<typeof vi.fn>>;
/** A query builder where every step returns itself and awaiting it gives `result`. */
function query(result: { data: unknown; error: unknown }): Chain & PromiseLike<unknown> {
  const chain: Chain = {};
  for (const m of ["select", "eq", "order"]) chain[m] = vi.fn(() => chain);
  (chain as unknown as PromiseLike<unknown>).then = ((ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok)) as never;
  return chain as Chain & PromiseLike<unknown>;
}

const fromWith = (result: { data: unknown; error: unknown }) => {
  const chain = query(result);
  const from = vi.fn(() => chain);
  return { client: { from } as unknown as SupabaseClient, from, chain };
};

const rpcWith = (result: { data: unknown; error: unknown }) => {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as unknown as SupabaseClient, rpc };
};

describe("squad coaches", () => {
  it("loadSquadCoachesReadsTheClubsSquadsAndGroupsCoachesBySquad", async () => {
    const rows = [
      { squad_id: "s1", coach_id: "c1" },
      { squad_id: "s1", coach_id: "c2" },
      { squad_id: "s2", coach_id: "c1" },
    ];
    const { client, from, chain } = fromWith({ data: rows, error: null });
    const map = await loadSquadCoaches(client, "club-1");
    expect(from).toHaveBeenCalledWith("squad_coaches");
    expect(chain.select).toHaveBeenCalledWith("squad_id, coach_id, squads!inner(club_id)");
    expect(chain.eq).toHaveBeenCalledWith("squads.club_id", "club-1");
    expect([...map.entries()]).toEqual([["s1", ["c1", "c2"]], ["s2", ["c1"]]]);
  });

  it("loadSquadCoachesGivesAnEmptyMapWhenTheTableIsMissing", async () => {
    for (const code of ["42P01", "PGRST205"]) {
      const { client } = fromWith({ data: null, error: { code, message: "missing" } });
      expect((await loadSquadCoaches(client, "club-1")).size).toBe(0);
    }
  });

  it("loadSquadCoachesThrowsOtherDatabaseErrors", async () => {
    const { client } = fromWith({ data: null, error: { code: "XX000", message: "Something broke." } });
    await expect(loadSquadCoaches(client, "club-1")).rejects.toMatchObject({ message: "Something broke." });
  });

  it("setSquadCoachesCallsTheDatabaseFunction", async () => {
    const { client, rpc } = rpcWith({ data: null, error: null });
    await setSquadCoaches(client, "s1", ["c1", "c2"]);
    expect(rpc).toHaveBeenCalledWith("set_squad_coaches", { p_squad_id: "s1", p_coach_ids: ["c1", "c2"] });
  });

  it("setSquadCoachesThrowsTheDatabaseMessage", async () => {
    const { client } = rpcWith({ data: null, error: { code: "P0001", message: "Only the club’s owner or co-owners can choose squad coaches." } });
    await expect(setSquadCoaches(client, "s1", [])).rejects.toMatchObject({ message: "Only the club’s owner or co-owners can choose squad coaches." });
  });

  it("setSquadCoachesExplainsAMissingFunction", async () => {
    for (const code of ["PGRST202", "42883"]) {
      const { client } = rpcWith({ data: null, error: { code, message: "Could not find the function" } });
      await expect(setSquadCoaches(client, "s1", ["c1"])).rejects.toMatchObject({
        message: "This needs the latest database update. Ask the club owner to run it.",
      });
    }
  });
});

describe("follow-up assignments", () => {
  it("loadFollowUpsReadsTheClubsAssignmentsByKey", async () => {
    const rows = [
      { item_key: "flag:u1", coach_id: "c1", assigned_at: "2026-12-14T09:30:00Z" },
      { item_key: "register:p1", coach_id: "c2", assigned_at: "2026-12-13T18:00:00+00:00" },
    ];
    const { client, from, chain } = fromWith({ data: rows, error: null });
    const map = await loadFollowUps(client, "club-1");
    expect(from).toHaveBeenCalledWith("follow_up_assignments");
    expect(chain.select).toHaveBeenCalledWith("item_key, coach_id, assigned_at");
    expect(chain.eq).toHaveBeenCalledWith("club_id", "club-1");
    expect(map.get("flag:u1")).toEqual({ coachId: "c1", assignedAt: new Date("2026-12-14T09:30:00Z") });
    expect(map.get("register:p1")?.assignedAt.getTime()).toBe(Date.UTC(2026, 11, 13, 18));
  });

  it("loadFollowUpsSkipsRowsWithAnUnreadableDate", async () => {
    const rows = [
      { item_key: "a", coach_id: "c1", assigned_at: "not a date" },
      { item_key: "b", coach_id: "c1", assigned_at: null },
      { item_key: "c", coach_id: "c1", assigned_at: "2026-12-14T09:30:00Z" },
    ];
    const { client } = fromWith({ data: rows, error: null });
    expect([...(await loadFollowUps(client, "club-1")).keys()]).toEqual(["c"]);
  });

  it("loadFollowUpsGivesAnEmptyMapWhenTheTableIsMissing", async () => {
    for (const code of ["42P01", "PGRST205"]) {
      const { client } = fromWith({ data: null, error: { code, message: "missing" } });
      expect((await loadFollowUps(client, "club-1")).size).toBe(0);
    }
  });

  it("loadFollowUpsThrowsOtherDatabaseErrors", async () => {
    const { client } = fromWith({ data: null, error: { code: "42501", message: "permission denied" } });
    await expect(loadFollowUps(client, "club-1")).rejects.toMatchObject({ message: "permission denied" });
  });

  it("assignAndClearCallTheDatabaseFunctions", async () => {
    const { client, rpc } = rpcWith({ data: null, error: null });
    await assignFollowUp(client, "club-1", "flag:u1", "c1");
    await clearFollowUp(client, "club-1", "flag:u1");
    expect(rpc.mock.calls).toEqual([
      ["assign_follow_up", { p_club_id: "club-1", p_item_key: "flag:u1", p_coach_id: "c1" }],
      ["clear_follow_up", { p_club_id: "club-1", p_item_key: "flag:u1" }],
    ]);
  });

  it("assignAndClearThrowTheDatabaseMessage", async () => {
    const { client } = rpcWith({ data: null, error: { code: "P0001", message: "That coach isn’t in your club." } });
    await expect(assignFollowUp(client, "club-1", "k", "c9")).rejects.toMatchObject({ message: "That coach isn’t in your club." });
    await expect(clearFollowUp(client, "club-1", "k")).rejects.toMatchObject({ message: "That coach isn’t in your club." });
  });

  it("assignAndClearExplainAMissingFunction", async () => {
    for (const code of ["PGRST202", "42883"]) {
      const { client } = rpcWith({ data: null, error: { code, message: "Could not find the function" } });
      const update = "This needs the latest database update. Ask the club owner to run it.";
      await expect(assignFollowUp(client, "club-1", "k", "c1")).rejects.toMatchObject({ message: update });
      await expect(clearFollowUp(client, "club-1", "k")).rejects.toMatchObject({ message: update });
    }
  });
});
