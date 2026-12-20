import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  damagePhotoUrl, deleteFleetItem, loadFleet, loadFleetItems, resolveDamage, saveFleetItem, setBoatFleetItem, setSavedBoatFleetItem,
} from "./fleetService";
import { loadDamageNeeds } from "./fleetNeeds";

type Result = { data: unknown; error: unknown };
type Row = Record<string, unknown>;

class Query implements PromiseLike<Result> {
  readonly calls: Array<[string, unknown[]]> = [];
  constructor(private readonly result: Result) {}
  private note(name: string, args: unknown[]) { this.calls.push([name, args]); return this; }
  select(...a: unknown[]) { return this.note("select", a); }
  eq(...a: unknown[]) { return this.note("eq", a); }
  is(...a: unknown[]) { return this.note("is", a); }
  in(...a: unknown[]) { return this.note("in", a); }
  order(...a: unknown[]) { return this.note("order", a); }
  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.result).then(ok, no);
  }
}

const missing = { data: null, error: { code: "PGRST205", message: "Could not find the table" } };

function fake(tables: Record<string, Result | Row[]>, rpcs: Record<string, Result | Row[]> = {}) {
  const queries: Array<{ table: string; q: Query }> = [];
  const asResult = (given: Result | Row[] | undefined): Result => (given === undefined ? { data: [], error: null } : Array.isArray(given) ? { data: given, error: null } : given);
  const rpc = vi.fn(async (name: string, _params: unknown) => asResult(rpcs[name] ?? { data: null, error: null }));
  const createSignedUrl = vi.fn(async () => ({ data: { signedUrl: "https://example.test/photo" }, error: null }));
  const client = {
    from: (table: string) => {
      const q = new Query(asResult(tables[table]));
      queries.push({ table, q });
      return q;
    },
    rpc,
    storage: { from: vi.fn(() => ({ createSignedUrl })) },
  } as unknown as SupabaseClient;
  return { client, rpc, queries, createSignedUrl };
}

const itemRow = (o: Row = {}): Row => ({
  id: "w", kind: "boat", name: "Wensum", boat_type: "8+", make: "Hughes", crew_weight: "75–85 kg", condition: "attention",
  condition_note: "Bow rigger loose", out_since: null, position: 0, ...o,
});

describe("fleetService", () => {
  it("theFleetIsHiddenUntilTheMigrationHasRun", async () => {
    expect(await loadFleetItems(fake({ fleet_items: missing }).client, "c-1")).toBeNull();
    expect(await loadFleet(fake({ fleet_items: missing }).client, "c-1")).toBeNull();
    expect(await loadFleet(fake({ fleet_items: [itemRow()] }, { fleet_item_uses: { data: null, error: { code: "PGRST202" } } }).client, "c-1")).toBeNull();
    expect(await loadDamageNeeds(fake({ fleet_items: missing }).client, "c-1")).toEqual([]);
  });

  it("loadsItemsOpenReportsUsesAndNames", async () => {
    const f = fake(
      {
        fleet_items: [itemRow(), itemRow({ id: "o", kind: "oars", name: "Sweep oars", condition: "ok", crew_weight: null })],
        damage_reports: [{ id: "r1", item_id: "w", reported_by: "u-ann", what: "Bow rigger loose.", photo_path: "u-ann/1.jpg", practice_id: "pr-1", created_at: "2026-12-17T08:12:00Z", resolved_at: null, resolution: null }],
        profiles: [{ id: "u-ann", display_name: "Ann Ash" }],
        practices: [{ id: "pr-1", title: "Water outing" }],
      },
      { fleet_item_uses: [{ fleet_item_id: "w", boat_id: "b1", boat_name: "M1 eight", session_id: "ws-1", practice_id: "pr-2", event_id: null, starts_at: "2026-12-19T08:00:00Z", title: "UT2 paddle" }] },
    );
    const fleet = await loadFleet(f.client, "c-1");
    expect(fleet?.items.map((i) => [i.name, i.kind, i.condition])).toEqual([["Wensum", "boat", "attention"], ["Sweep oars", "oars", "ok"]]);
    expect(fleet?.openReports[0]).toMatchObject({ id: "r1", itemId: "w", photoPath: "u-ann/1.jpg", resolution: null });
    expect(fleet?.uses[0]).toMatchObject({ itemId: "w", title: "UT2 paddle", startsAt: new Date("2026-12-19T08:00:00Z") });
    expect(fleet?.names.get("u-ann")).toBe("Ann Ash");
    expect(fleet?.practiceTitles.get("pr-1")).toBe("Water outing");
    // Only open reports, and never select * (columns are listed).
    const reports = f.queries.find((q) => q.table === "damage_reports")!.q.calls;
    expect(reports).toContainEqual(["is", ["resolved_at", null]]);
    expect(f.queries.every((q) => !q.q.calls.some(([n, a]) => n === "select" && a[0] === "*"))).toBe(true);
    expect(f.rpc).toHaveBeenCalledWith("fleet_item_uses", { p_items: null });
  });

  it("writesGoThroughTheDatabaseFunctions", async () => {
    const f = fake({}, { save_fleet_item: { data: "new-id", error: null } });
    expect(await saveFleetItem(f.client, null, { kind: "oars", name: " Sculls ", boatType: "4 pairs", make: "", crewWeight: "60 kg", condition: "attention", conditionNote: "1 blade cracked" })).toBe("new-id");
    expect(f.rpc).toHaveBeenLastCalledWith("save_fleet_item", {
      p_item: null, p_kind: "oars", p_name: "Sculls", p_boat_type: "4 pairs", p_make: null, p_crew_weight: null,
      p_condition: "attention", p_condition_note: "1 blade cracked", p_position: null,
    });
    await deleteFleetItem(f.client, "w");
    expect(f.rpc).toHaveBeenLastCalledWith("delete_fleet_item", { p_item: "w" });
    await resolveDamage(f.client, "r1", "out");
    expect(f.rpc).toHaveBeenLastCalledWith("resolve_damage", { p_report: "r1", p_resolution: "out" });
    await setBoatFleetItem(f.client, "b1", "w");
    expect(f.rpc).toHaveBeenLastCalledWith("set_boat_fleet_item", { p_boat: "b1", p_item: "w" });
    await setSavedBoatFleetItem(f.client, "s1", null);
    expect(f.rpc).toHaveBeenLastCalledWith("set_saved_boat_fleet_item", { p_saved: "s1", p_item: null });
  });

  it("theDatabasesWordsAreShown", async () => {
    const f = fake({}, { resolve_damage: { data: null, error: { code: "P0001", message: "Only your club’s coaches and admins can change the fleet." } } });
    await expect(resolveDamage(f.client, "r1", "fixed")).rejects.toThrow("Only your club’s coaches and admins can change the fleet.");
  });

  it("aPhotoIsReadThroughASignedAddress", async () => {
    const f = fake({});
    expect(await damagePhotoUrl(f.client, "u-ann/1.jpg")).toBe("https://example.test/photo");
    expect(f.createSignedUrl).toHaveBeenCalledWith("u-ann/1.jpg", 3600);
  });
});
