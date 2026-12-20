import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  addRaceFee, isMissing, loadRaceData, loadRaceDetail, loadRaceMeta, loadRaceNeedLines, publishRaceTravel, raceMetaAvailable, saveRaceEntry,
  saveRaceVehicle, setRaceEntriesMeta, setRaceSeat,
} from "./raceService";

type Result = { data: unknown; error: unknown };
type Tables = Record<string, Result | ((q: Query) => Result)>;
interface Query { table: string; columns: string; filters: [string, string, unknown][] }

/** A client whose tables answer from `tables` (missing ones as PostgREST does) and whose functions from `rpc`. */
function fake(tables: Tables, rpc: Record<string, Result> = {}) {
  const calls: { name: string; params: unknown }[] = [];
  const from = (table: string) => {
    const q: Query = { table, columns: "", filters: [] };
    const answer = (): Result => {
      const t = tables[table];
      if (!t) return { data: null, error: { code: "PGRST205", message: `no ${table}` } };
      return typeof t === "function" ? t(q) : t;
    };
    const chain: Record<string, unknown> = {
      select: (c = "*") => { q.columns = c; return chain; },
      eq: (c: string, v: unknown) => { q.filters.push(["eq", c, v]); return chain; },
      in: (c: string, v: unknown) => { q.filters.push(["in", c, v]); return chain; },
      gte: () => chain, lt: () => chain, order: () => chain, limit: () => Promise.resolve(answer()),
      range: () => Promise.resolve(answer()),
      single: () => {
        const r = answer();
        return Promise.resolve({ ...r, data: Array.isArray(r.data) ? r.data[0] ?? null : r.data });
      },
    };
    return chain;
  };
  const client = {
    from,
    rpc: vi.fn((name: string, params: unknown) => {
      calls.push({ name, params });
      return Promise.resolve(rpc[name] ?? { data: null, error: null });
    }),
  } as unknown as SupabaseClient;
  return { client, calls };
}

const raceRow = {
  id: "cam", club_id: "c", kind: "race", name: "Head of the Cam", first_day: "2027-01-23", last_day: "2027-01-23", place: "Cambridge",
  event_squads: [], entries_close_on: "2027-01-08", entry_fee_pence: 1200, travel_published_at: null,
};
const base: Tables = {
  club_events: { data: [raceRow], error: null },
  water_sessions: { data: [{ id: "ws", event_id: "cam" }], error: null },
  session_boats: { data: [{ id: "w8", session_id: "ws", name: "W8+", boat_type: "8+", fleet_item_id: "bure", session_boat_seats: [{ seat: 1, user_id: "eve" }, { seat: 0, user_id: "cox" }] }], error: null },
  profiles: { data: [{ id: "eve", display_name: "Eve Elm", category: "senior" }, { id: "cox", display_name: "Ola Park", category: "novice" }], error: null },
  club_safety_rules: { data: [{ category: "senior", needs_br_to_race: true }, { category: "novice", needs_br_to_race: false }], error: null },
  race_entries: { data: [], error: null },
  athlete_safety: { data: [{ user_id: "cox", br_number: null }], error: null },
  fees: { data: [{ id: "f", race_event_id: "cam", fee_members: [{ user_id: "eve", status: "paid" }] }], error: null },
  race_vehicles: { data: [{ id: "v1", event_id: "cam", kind: "car", label: null, driver_id: "eve", seats: 4, leaves_at: "06:15:00", leaves_from: "Uni Village", load_at: null, note: null, position: 0 }], error: null },
  race_vehicle_boats: { data: [], error: null },
  race_seats: { data: [{ vehicle_id: "v1", user_id: "cox" }], error: null },
  race_drivers: { data: [{ user_id: "eve", drives: "car", seats: 4 }], error: null },
  fleet_items: { data: [{ id: "bure", kind: "boat", name: "Bure", boat_type: "8+", condition: "ok" }], error: null },
};

describe("reading races", () => {
  it("isMissingKnowsThePartsNotMadeYet", () => {
    for (const code of ["PGRST202", "42883", "42P01", "PGRST205", "42703"]) expect(isMissing({ code })).toBe(true);
    expect(isMissing({ code: "42501" })).toBe(false);
    expect(isMissing(new Error("x"))).toBe(false);
  });

  it("loadRaceDetailReadsEverythingTheTabsShow", async () => {
    const { client } = fake(base, { is_club_admin: { data: true, error: null } });
    const d = await loadRaceDetail(client, "c", "cam");
    expect(d.ready).toBe(true);
    expect(d.isAdmin).toBe(true);
    expect(d.race).toMatchObject({ name: "Head of the Cam", entriesCloseOn: "2027-01-08", entryFeePence: 1200 });
    expect(d.boats).toEqual([{ id: "w8", eventId: "cam", sessionId: "ws", name: "W8+", boatType: "8+", fleetItemId: "bure", seats: [{ seat: 0, userId: "cox" }, { seat: 1, userId: "eve" }] }]);
    expect(d.vehicles[0]).toMatchObject({ kind: "car", driverId: "eve", leavesAt: "06:15", leavesFrom: "Uni Village" });
    expect(d.seats).toEqual([{ vehicleId: "v1", userId: "cox" }]);
    expect(d.drivers).toEqual([{ userId: "eve", drives: "car", seats: 4 }]);
    expect(d.fee?.members).toEqual([{ userId: "eve", status: "paid" }]);
    expect(d.rules).toEqual({ senior: true, novice: false });
    expect(d.numbers).toEqual(new Map());
    expect(d.fleet.get("bure")?.name).toBe("Bure");
  });

  it("beforeTheMigrationTheNewTabsAreNotReady", async () => {
    const { club_events: _e, race_entries: _r, ...rest } = base;
    const { entries_close_on: _a, entry_fee_pence: _b, travel_published_at: _c, ...oldRace } = raceRow;
    const { client } = fake({ ...rest, club_events: { data: [oldRace], error: null } }, { is_club_admin: { data: null, error: { code: "PGRST202" } } });
    const d = await loadRaceDetail(client, "c", "cam");
    expect(d.ready).toBe(false);
    expect(d.isAdmin).toBe(false);
    expect(d.vehicles).toEqual([]);
  });

  it("anotherErrorIsThrownWithTheDatabasesMessage", async () => {
    const { client } = fake({ ...base, race_entries: { data: null, error: { code: "42501", message: "permission denied" } } });
    await expect(loadRaceDetail(client, "c", "cam")).rejects.toThrow("permission denied");
  });

  it("theListCountsVehiclesAndNeedsDoingHasItsLines", async () => {
    const { client } = fake(base);
    const data = await loadRaceData(client, "c");
    expect(data.columns).toBe(true);
    expect(data.vehicles.get("cam")).toBe(1);
    expect(data.numbers).toEqual(new Map());
    const lines = await loadRaceNeedLines(client, "c", new Date(2026, 11, 28));
    expect(lines.map((l) => l.text)).toEqual(["Entries close Fri 8 Jan · W8+ not entered yet", "Eve Elm in the W8+ has no British Rowing number"]);
  });

  it("theEditorsMetaIsNullBeforeTheMigration", async () => {
    expect(await loadRaceMeta(fake(base).client, "cam")).toEqual({ entriesCloseOn: "2027-01-08", entryFeePence: 1200 });
    expect(await loadRaceMeta(fake({ club_events: { data: null, error: { code: "42703" } } }).client, "cam")).toBeNull();
    expect(await raceMetaAvailable(fake(base).client)).toBe(true);
    expect(await raceMetaAvailable(fake({ club_events: { data: null, error: { code: "42703" } } }).client)).toBe(false);
  });
});

describe("writes go through the database functions", () => {
  it("sendsTheParameterNames", async () => {
    const { client, calls } = fake({}, { add_race_fee: { data: "fee-1", error: null }, publish_race_travel: { data: 7, error: null }, save_race_vehicle: { data: "v9", error: null } });
    await saveRaceEntry(client, "w8", "Senior · IM3", true);
    await setRaceEntriesMeta(client, "cam", "2027-01-08", 1200);
    expect(await addRaceFee(client, "cam", { title: null, dueOn: null, howToPay: "Bank transfer", alert: true })).toBe("fee-1");
    await setRaceSeat(client, "cam", "eve", null);
    expect(await publishRaceTravel(client, "cam")).toBe(7);
    expect(await saveRaceVehicle(client, null, "cam", {
      kind: "car", label: " ", driverId: "ann", seats: 4, leavesAt: "06:15", leavesFrom: "Uni Village", loadAt: null, note: "", boatIds: ["w8"], itemIds: [],
    })).toBe("v9");
    expect(calls).toEqual([
      { name: "save_race_entry", params: { p_boat: "w8", p_category: "Senior · IM3", p_entered: true } },
      { name: "set_race_entries_meta", params: { p_event: "cam", p_entries_close_on: "2027-01-08", p_entry_fee_pence: 1200 } },
      { name: "add_race_fee", params: { p_event: "cam", p_title: null, p_due_on: null, p_how_to_pay: "Bank transfer", p_alert: true } },
      { name: "set_race_seat", params: { p_event: "cam", p_user: "eve", p_vehicle: null } },
      { name: "publish_race_travel", params: { p_event: "cam" } },
      { name: "save_race_vehicle", params: {
        p_vehicle: null, p_event: "cam", p_kind: "car", p_label: null, p_driver: "ann", p_seats: 4, p_leaves_at: "06:15", p_leaves_from: "Uni Village",
        p_load_at: null, p_note: null, p_boats: [], p_items: [],
      } },
    ]);
  });

  it("aRefusalComesBackAsTheDatabaseSaysIt", async () => {
    const { client } = fake({}, { set_race_seat: { data: null, error: { message: "It's full." } } });
    await expect(setRaceSeat(client, "cam", "eve", "v1")).rejects.toThrow("It's full.");
  });
});
