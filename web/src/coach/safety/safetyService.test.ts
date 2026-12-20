import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";
import {
  isMissing, loadAccess, loadClubFeeRows, loadLaunchDrivers, loadRowerFees, loadSafetyDetails, loadSafetyRules, loadWaterFlag, recordSafetyTest,
  reportIncident, setWaterFlag,
} from "./safetyService";

type Answer = { data: unknown; error: unknown };

/** A client whose functions and tables answer as given; every call is kept. */
function fake(rpcs: Record<string, Answer> = {}, tables: Record<string, Answer> = {}) {
  const calls: { kind: string; name: string; args: unknown[] }[] = [];
  const query = (table: string) => {
    const answer = tables[table] ?? { data: [], error: null };
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "order"]) q[m] = (...args: unknown[]) => { calls.push({ kind: m, name: table, args }); return q; };
    q.range = () => Promise.resolve(answer);
    q.maybeSingle = () => Promise.resolve(answer);
    return q;
  };
  const client = {
    rpc: vi.fn(async (name: string, params: unknown) => {
      calls.push({ kind: "rpc", name, args: [params] });
      return rpcs[name] ?? { data: null, error: null };
    }),
    from: (table: string) => query(table),
  } as unknown as SupabaseClient;
  return { client, calls };
}

const notThere = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };

describe("before the migration has run", () => {
  test("everyReadAnswersNullInsteadOfFailing", async () => {
    const { client } = fake(
      { can_manage_safety: notThere, is_club_admin: notThere, safety_details: notThere },
      {
        club_safety_rules: { data: null, error: { code: "42P01" } }, clubs: { data: null, error: { code: "42703" } },
        practices: { data: null, error: { code: "42703" } }, fee_members: { data: null, error: { code: "PGRST205" } },
      },
    );
    expect(await loadAccess(client, "c")).toBeNull();
    expect(await loadSafetyDetails(client, null)).toBeNull();
    expect(await loadSafetyRules(client, "c")).toBeNull();
    expect(await loadWaterFlag(client, "c")).toBeNull();
    expect(await loadLaunchDrivers(client, ["p"])).toBeNull();
    expect(await loadClubFeeRows(client, "c")).toBeNull();
  });

  test("anyOtherErrorStillFails", async () => {
    const { client } = fake({ safety_details: { data: null, error: { code: "42501", message: "permission denied" } } });
    await expect(loadSafetyDetails(client, null)).rejects.toThrow("permission denied");
    expect(isMissing({ code: "42501" })).toBe(false);
  });
});

describe("reading", () => {
  const row = {
    user_id: "a", emergency_name: "Mum", emergency_phone: "0770", emergency_relation: "Mother", medical_notes: "Asthma",
    medical_updated_at: "2026-10-06T09:00:00Z", br_number: "AB1", swim_test_on: "2026-09-14", capsize_drill_on: null, launch_driver: true, car_driver: false,
  };

  test("aListNeverCarriesMedicalNotesButOneRowersPageDoes", async () => {
    const { client, calls } = fake({ safety_details: { data: [row], error: null } });
    const list = await loadSafetyDetails(client, null);
    expect(list?.get("a")).toMatchObject({ emergencyName: "Mum", medicalNotes: null, medicalUpdatedAt: null, swimTestOn: "2026-09-14", launchDriver: true });
    expect(calls[0].args[0]).toEqual({ p_users: null });
    const one = await loadSafetyDetails(client, ["a"], true);
    expect(one?.get("a")?.medicalNotes).toBe("Asthma");
    expect(calls[1].args[0]).toEqual({ p_users: ["a"], p_with_medical: true });
  });

  test("aCategoryWithNoRowHasTheDefaults", async () => {
    const { client } = fake({}, {
      club_safety_rules: { data: [{ category: "novice", needs_swim_test: false, needs_capsize_drill: true, needs_contact: true, needs_br_to_race: false, needs_launch_driver: true }], error: null },
    });
    const rules = await loadSafetyRules(client, "c");
    expect(rules?.novice.needsSwimTest).toBe(false);
    expect(rules?.senior.needsBrToRace).toBe(true);
  });

  test("feesAreReadForTheClubAndForOneRower", async () => {
    const { client, calls } = fake({}, {
      fee_members: { data: [
        { fee_id: "f1", user_id: "a", status: "owed", amount_due_pence: 12000, amount_paid_pence: 0, fees: { title: "Membership", due_on: "2026-12-11" } },
        { fee_id: "f2", user_id: "a", status: "declined", amount_due_pence: 0, amount_paid_pence: 0, fees: { title: "Camp", due_on: null } },
      ], error: null },
    });
    expect(await loadClubFeeRows(client, "c")).toEqual([
      { userId: "a", status: "owed", dueP: 12000, paidP: 0 }, { userId: "a", status: "declined", dueP: 0, paidP: 0 },
    ]);
    expect(calls.find((c) => c.kind === "eq" && c.name === "fee_members")?.args).toEqual(["fees.club_id", "c"]);
    expect(await loadRowerFees(client, "a")).toEqual([{ feeId: "f1", title: "Membership", status: "owed", dueP: 12000, paidP: 0, dueOn: "2026-12-11" }]);
  });

  test("theWaterFlag", async () => {
    const { client } = fake({}, { clubs: { data: { water_flag: "amber", water_note: "crews of 8 and 4 only", water_set_at: "2026-12-18T07:00:00Z", water_set_by: "u" }, error: null } });
    expect(await loadWaterFlag(client, "c")).toMatchObject({ flag: "amber", note: "crews of 8 and 4 only", setBy: "u" });
  });
});

describe("writing goes through the database's functions", () => {
  test("recordSetWaterFlagAndReport", async () => {
    const { client, calls } = fake({ record_safety_test: { data: 3, error: null }, report_incident: { data: "i1", error: null } });
    expect(await recordSafetyTest(client, ["a", "b", "c"], "swim", "2026-12-15")).toBe(3);
    expect(calls[0]).toEqual({ kind: "rpc", name: "record_safety_test", args: [{ p_users: ["a", "b", "c"], p_test: "swim", p_on: "2026-12-15" }] });
    await setWaterFlag(client, "amber", "  crews of 8 only ");
    expect(calls[1].args[0]).toEqual({ p_flag: "amber", p_note: "crews of 8 only" });
    await setWaterFlag(client, null, "anything");
    expect(calls[2].args[0]).toEqual({ p_flag: null, p_note: null });
    const at = new Date("2026-12-17T06:45:00Z");
    expect(await reportIncident(client, "p1", at, " Capsize at the bridge ")).toBe("i1");
    expect(calls[3].args[0]).toEqual({ p_practice: "p1", p_happened_at: "2026-12-17T06:45:00.000Z", p_what: "Capsize at the bridge" });
  });

  test("aRefusalCarriesTheDatabasesWords", async () => {
    const { client } = fake({ record_safety_test: { data: null, error: { code: "P0001", message: "Only your club's coaches, admins and safety officer can record tests." } } });
    await expect(recordSafetyTest(client, ["a"], "capsize", null)).rejects.toThrow(/safety officer can record tests/);
  });
});
