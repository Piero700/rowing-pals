import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissing, type Me, type Row } from "./goData";
import { type FeeItem, type FeeStatus, isForMe, type MyFee, type OrderLine } from "./feeRules";

const FEE_COLUMNS = "id, title, kind, audience, amount_pence, due_on, how_to_pay, can_pay_in_parts, places, signup_by, closed_at, race_event_id";

function fail(error: unknown): never {
  throw error;
}

/** The fees the rower can see, each marked whether it is theirs, with their own row. Null where the database has no
 * fees yet (the new parts hide). `only` reads one fee. */
export async function loadFees(client: SupabaseClient, me: Me, only?: string): Promise<MyFee[] | null> {
  if (!me.clubId) return [];
  const read = only ? client.from("fees").select(FEE_COLUMNS).eq("id", only) : client.from("fees").select(FEE_COLUMNS).eq("club_id", me.clubId);
  const fees = await read;
  if (fees.error) return isMissing(fees.error) ? null : fail(fees.error);
  const rows = (fees.data ?? []) as Row[];
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id as string);
  const [members, squads, people, mySquads] = await Promise.all([
    client.from("fee_members").select("fee_id, status, amount_due_pence, amount_paid_pence, paid_on, says_paid_how").eq("user_id", me.id).in("fee_id", ids),
    client.from("fee_squads").select("fee_id, squad_id").in("fee_id", ids),
    client.from("fee_people").select("fee_id").eq("user_id", me.id).in("fee_id", ids),
    client.from("squad_members").select("squad_id").eq("user_id", me.id),
  ]);
  if (members.error) fail(members.error);
  if (squads.error) fail(squads.error);
  if (people.error) fail(people.error);
  const mine = new Map(((members.data ?? []) as Row[]).map((m) => [m.fee_id as string, m]));
  const named = new Set(((people.data ?? []) as Row[]).map((p) => p.fee_id as string));
  const squadIds = mySquads.error ? [] : ((mySquads.data ?? []) as Row[]).map((s) => s.squad_id as string);
  const limited = rows.filter((r) => r.kind === "signup" && r.places !== null).map((r) => r.id as string);
  const taken = new Map<string, number>();
  if (limited.length > 0) {
    const res = await client.rpc("fee_places_taken", { p_fees: limited });
    if (!res.error) for (const t of (res.data ?? []) as Row[]) taken.set(t.fee_id as string, Number(t.taken));
  }
  return rows.map((r) => {
    const id = r.id as string;
    const m = mine.get(id);
    const audience = (r.audience as MyFee["audience"]) ?? "club";
    return {
      id,
      title: r.title as string,
      kind: r.kind as MyFee["kind"],
      audience,
      amountPence: (r.amount_pence as number | null) ?? null,
      dueOn: (r.due_on as string | null) ?? null,
      howToPay: (r.how_to_pay as string | null) ?? null,
      canPayInParts: r.can_pay_in_parts === true,
      places: (r.places as number | null) ?? null,
      signupBy: (r.signup_by as string | null) ?? null,
      closed: r.closed_at !== null && r.closed_at !== undefined,
      raceEventId: (r.race_event_id as string | null) ?? null,
      forMe: isForMe(
        { audience, squadIds: ((squads.data ?? []) as Row[]).filter((s) => s.fee_id === id).map((s) => s.squad_id as string) },
        { hasRow: m !== undefined, named: named.has(id), isRower: me.isRower, mySquads: squadIds },
      ),
      mine: m
        ? {
            status: m.status as FeeStatus,
            duePence: Number(m.amount_due_pence ?? 0),
            paidPence: Number(m.amount_paid_pence ?? 0),
            paidOn: (m.paid_on as string | null) ?? null,
            saysPaidHow: (m.says_paid_how as string | null) ?? null,
          }
        : null,
      taken: taken.has(id) ? (taken.get(id) ?? 0) : null,
    };
  });
}

/** A kit order's items, in order, and the rower's own order. */
export async function loadOrder(client: SupabaseClient, me: Me, feeId: string): Promise<{ items: FeeItem[]; lines: OrderLine[] }> {
  const [items, orders] = await Promise.all([
    client.from("fee_items").select("id, name, price_pence, sizes, position").eq("fee_id", feeId).order("position"),
    client.from("fee_orders").select("item_id, size, quantity").eq("fee_id", feeId).eq("user_id", me.id),
  ]);
  if (items.error) fail(items.error);
  if (orders.error) fail(orders.error);
  return {
    items: ((items.data ?? []) as Row[]).map((i) => ({
      id: i.id as string,
      name: i.name as string,
      pricePence: Number(i.price_pence ?? 0),
      sizes: ((i.sizes as string[] | null) ?? []).filter(Boolean),
    })),
    lines: ((orders.data ?? []) as Row[]).map((o) => ({ itemId: o.item_id as string, size: (o.size as string | null) ?? "", quantity: Number(o.quantity ?? 0) })),
  };
}

/** I’ve paid, with how (optional). The treasurer confirms it. */
export async function saysPaid(client: SupabaseClient, feeId: string, how: string): Promise<void> {
  const { error } = await client.rpc("fee_says_paid", { p_fee: feeId, p_how: how.trim() || null });
  if (error) throw error;
}

/** I want a place (true) or Not this time (false). */
export async function answerSignup(client: SupabaseClient, feeId: string, yes: boolean): Promise<void> {
  const { error } = await client.rpc("fee_answer", { p_fee: feeId, p_yes: yes });
  if (error) throw error;
}

/** Replaces the rower's order; returns what they owe for it. An empty order takes them off it. */
export async function saveOrder(client: SupabaseClient, feeId: string, lines: { item_id: string; size: string; quantity: number }[]): Promise<number> {
  const { data, error } = await client.rpc("save_fee_order", { p_fee: feeId, p_lines: lines });
  if (error) throw error;
  return Number(data ?? 0);
}
