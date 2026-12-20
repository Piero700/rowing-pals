import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { loadFees, loadPayments, loadPaymentsAccess, remindFee, saveFee, setFeeMember } from "./feeService";

type Answer = { data: unknown; error: unknown };

/** A pretend database: each table answers with its rows, whatever the filters; calls are recorded. */
function fakeClient(tables: Record<string, Answer>, rpc: Record<string, Answer> = {}) {
  const calls: { table: string; select?: string; filters: unknown[][] }[] = [];
  const from = (table: string) => {
    const call = { table, filters: [] as unknown[][] } as { table: string; select?: string; filters: unknown[][] };
    calls.push(call);
    const builder: Record<string, unknown> = {};
    for (const name of ["eq", "in", "order", "range"]) builder[name] = (...args: unknown[]) => { call.filters.push([name, ...args]); return builder; };
    builder.select = (columns: string) => { call.select = columns; return builder; };
    builder.single = () => builder;
    builder.then = (ok: (a: Answer) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(tables[table] ?? { data: [], error: null }).then(ok, bad);
    return builder;
  };
  const client = {
    from,
    rpc: vi.fn((fn: string) => Promise.resolve(rpc[fn] ?? { data: null, error: null })),
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: "me" } } }, error: null }) },
  };
  return { client: client as unknown as SupabaseClient, calls, rpc: client.rpc };
}

const feeRow = {
  id: "f-1", title: "Kit order · Autumn", kind: "pick", audience: "club", amount_pence: null, due_on: "2026-12-11", how_to_pay: "Bank transfer",
  can_pay_in_parts: false, places: null, signup_by: "2026-12-11", closed_at: null, race_event_id: "ev-1", created_at: "2026-11-01T10:00:00Z",
};

describe("Payments' reads", () => {
  it("putsAFeeTogetherFromItsTables", async () => {
    const { client, calls } = fakeClient({
      fees: { data: [feeRow], error: null },
      fee_items: { data: [{ id: "i2", fee_id: "f-1", name: "Hoodie", price_pence: 3200, sizes: ["M"], position: 1 }, { id: "i1", fee_id: "f-1", name: "AIO", price_pence: 4800, sizes: [], position: 0 }], error: null },
      fee_members: { data: [{ fee_id: "f-1", user_id: "a", status: "says_paid", amount_due_pence: 4800, amount_paid_pence: 0, paid_on: null, method: null, says_paid_at: "2026-12-16T10:00:00Z", says_paid_how: "Cash to Jo", reminded_at: null }], error: null },
      fee_orders: { data: [{ fee_id: "f-1", user_id: "a", item_id: "i1", size: "", quantity: 1 }], error: null },
      club_events: { data: [{ id: "ev-1", name: "Norwich Head" }], error: null },
    });
    const [f] = (await loadFees(client, "c-1")) ?? [];
    expect(f).toMatchObject({ id: "f-1", kind: "pick", amountPence: null, signupBy: "2026-12-11", raceName: "Norwich Head", howToPay: "Bank transfer" });
    expect(f.items.map((i) => i.id)).toEqual(["i1", "i2"]);
    expect(f.members[0]).toMatchObject({ userId: "a", status: "says_paid", duePence: 4800, saysPaidHow: "Cash to Jo" });
    expect(f.orders).toEqual([{ userId: "a", itemId: "i1", size: "", quantity: 1 }]);
    // Only the club's own rows are asked for.
    expect(calls.find((c) => c.table === "fee_members")?.filters).toContainEqual(["eq", "fees.club_id", "c-1"]);
  });

  it("namesTheLinkToItsFeeSoTheJoinIsNeverAmbiguous", async () => {
    // fee_orders links fee_items and fees too, so a bare fees(...) from fee_items is refused (PGRST201, found on staging).
    const { client, calls } = fakeClient({ fees: { data: [feeRow], error: null } });
    await loadFees(client, "c-1");
    for (const table of ["fee_squads", "fee_people", "fee_items", "fee_members", "fee_orders"]) {
      expect(calls.find((c) => c.table === table)?.select).toContain(`fees!${table}_fee_id_fkey!inner(club_id)`);
    }
  });

  it("isNullBeforeTheMigrationHasRun", async () => {
    const { client } = fakeClient({ fees: { data: null, error: { code: "42P01", message: "relation does not exist" } } });
    expect(await loadFees(client, "c-1")).toBeNull();
    expect(await loadPayments(client, "c-1")).toBeNull();
  });

  it("throwsAnyOtherError", async () => {
    const { client } = fakeClient({ fees: { data: null, error: { code: "500", message: "Network down." } } });
    await expect(loadFees(client, "c-1")).rejects.toThrow("Network down.");
  });

  it("namesPeopleAndTheirSquads", async () => {
    const { client } = fakeClient({
      fees: { data: [], error: null },
      profiles: { data: [{ id: "a", display_name: "Ann Ash", club_role: "member", category: "senior", is_coach: false, is_rower: true, club_joined_at: null }], error: null },
      squads: { data: [{ id: "s1", name: "Senior women", squad_members: [{ user_id: "a" }] }], error: null },
    });
    const data = await loadPayments(client, "c-1");
    expect(data?.people.get("a")).toEqual({ id: "a", name: "Ann Ash", isRower: true, squadIds: ["s1"], inClub: true });
    expect(data?.myId).toBe("me");
  });

  it("asksTheDatabaseWhoIsAnAdmin", async () => {
    expect(await loadPaymentsAccess(fakeClient({}, { is_club_admin: { data: true, error: null } }).client, "c-1")).toBe(true);
    expect(await loadPaymentsAccess(fakeClient({}, { is_club_admin: { data: null, error: { code: "PGRST202" } } }).client, "c-1")).toBe(false);
  });
});

describe("Payments' writes", () => {
  it("savesAFeeWithItsKindsOwnFields", async () => {
    const { client, rpc } = fakeClient({}, { save_fee: { data: "f-9", error: null } });
    const id = await saveFee(client, null, {
      title: " Kit ", kind: "pick", amountPence: 999, dueOn: null, howToPay: "  ", canPayInParts: true, places: 4, signupBy: "2026-12-11", squadIds: [],
      items: [{ id: null, name: "AIO", pricePence: 4800, sizes: ["S"] }],
    });
    expect(id).toBe("f-9");
    expect(rpc).toHaveBeenCalledWith("save_fee", {
      p_fee: null, p_title: "Kit", p_kind: "pick", p_amount_pence: null, p_due_on: null, p_how_to_pay: null, p_can_pay_in_parts: true,
      p_places: null, p_signup_by: "2026-12-11", p_squads: [], p_items: [{ id: null, name: "AIO", price_pence: 4800, sizes: ["S"] }], p_alert: true,
    });
  });

  it("marksPaidWithTheDayHowAndAmount", async () => {
    const { client, rpc } = fakeClient({});
    await setFeeMember(client, "f-1", "a", "paid", { amountPence: 6000, paidOn: "2026-12-18", method: " Cash " });
    expect(rpc).toHaveBeenCalledWith("set_fee_member", { p_fee: "f-1", p_user: "a", p_action: "paid", p_amount_pence: 6000, p_paid_on: "2026-12-18", p_method: "Cash" });
  });

  it("saysWhatTheDatabaseRefused", async () => {
    const { client } = fakeClient({}, { remind_fee: { data: null, error: { code: "P0001", message: "Only your club's admins can send reminders." } } });
    await expect(remindFee(client, "f-1")).rejects.toThrow("Only your club's admins can send reminders.");
    const before = fakeClient({}, { remind_fee: { data: null, error: { code: "PGRST202", message: "x" } } });
    await expect(remindFee(before.client, "f-1")).rejects.toThrow("This needs the latest database update.");
  });
});
