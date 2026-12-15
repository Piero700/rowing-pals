import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { coachesNotRowing, rowersOnly } from "./calendarService";

/** A client whose tables answer with these rows. */
function client(tables: Record<string, unknown[]>): SupabaseClient {
  const from = (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order"]) q[m] = () => q;
    q.range = (a: number, b: number) =>
      Promise.resolve(tables[table] ? { data: tables[table].slice(a, b + 1), error: null } : { data: null, error: { message: "no table" } });
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

describe("who a session is for (decision 129)", () => {
  it("aCoachInNoSquadIsLeftOutAndOneInASquadIsNot", async () => {
    const db = client({ profiles: [{ id: "coach" }, { id: "captain" }], squads: [{ id: "s", name: "Men", squad_members: [{ user_id: "captain" }] }] });
    expect(await coachesNotRowing(db, "c-1")).toEqual(new Set(["coach"]));
  });

  it("nobodyIsLeftOutWhenCoachesCantBeRead", async () => {
    expect(await coachesNotRowing(client({}), "c-1")).toEqual(new Set());
  });

  it("aCoachWhoAnsweredStaysIn", () => {
    const audience = { p1: new Set(["ann", "coach"]), p2: new Set(["ann", "coach"]) };
    expect(rowersOnly(audience, new Set(["coach"]), { p1: [{ userId: "coach" }] })).toEqual({ p1: new Set(["ann", "coach"]), p2: new Set(["ann"]) });
  });
});
