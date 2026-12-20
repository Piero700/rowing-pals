// Payments' reads (through RLS) and writes (only the database functions of docs/migrations/2026-12-20-club-management.sql).
// Until that migration has run the reads give null and the page and its side bar item stay hidden.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "../../lib/fetchAllPages";
import { loadClubMembers, loadSquads } from "../club/clubService";
import type { Fee, FeeDraft, FeeItem, FeeKind, FeeMember, FeeOrderLine, FeeStatus, MemberAction, PaymentsData, PayPerson } from "./feeTypes";

type Json = Record<string, unknown>;

/** PostgREST's "could not find the function / table", and Postgres's "undefined function / table". */
const MISSING = new Set(["PGRST202", "42883", "42P01", "PGRST205"]);

export const isMissing = (error: unknown): boolean => MISSING.has(String((error as { code?: unknown } | null)?.code ?? ""));

export function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  const text = (error as { message?: unknown } | null)?.message;
  return new Error(typeof text === "string" && text !== "" ? text : "Something went wrong.");
}

async function call(client: SupabaseClient, fn: string, args: Json): Promise<unknown> {
  const { data, error } = await client.rpc(fn, args);
  if (!error) return data;
  if (isMissing(error)) throw new Error("This needs the latest database update. Ask the club owner to run it.");
  throw toError(error);
}

/** Whether the signed-in person may use Payments: an owner, co-owner or admin of the club, with the migration run. */
export async function loadPaymentsAccess(client: SupabaseClient, clubId: string): Promise<boolean> {
  const { data, error } = await client.rpc("is_club_admin", { p_club: clubId });
  if (error) {
    if (isMissing(error)) return false;
    throw toError(error);
  }
  return data === true;
}

const str = (r: Json, k: string): string => String(r[k] ?? "");
const optStr = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);
const optNum = (v: unknown): number | null => (v === null || v === undefined ? null : num(v));

const KINDS: FeeKind[] = ["group", "signup", "pick"];
const STATUSES: FeeStatus[] = ["owed", "says_paid", "part_paid", "paid", "waived", "declined"];

export function decodeMember(r: Json): FeeMember {
  const status = STATUSES.find((s) => s === r.status) ?? "owed";
  return {
    userId: str(r, "user_id"), status, duePence: num(r.amount_due_pence), paidPence: num(r.amount_paid_pence),
    paidOn: optStr(r.paid_on), method: optStr(r.method), saysPaidAt: optStr(r.says_paid_at), saysPaidHow: optStr(r.says_paid_how),
    remindedAt: optStr(r.reminded_at),
  };
}

function decodeItem(r: Json): FeeItem {
  return { id: str(r, "id"), name: str(r, "name"), pricePence: num(r.price_pence), sizes: Array.isArray(r.sizes) ? r.sizes.map(String) : [], position: num(r.position) };
}

function decodeOrder(r: Json): FeeOrderLine {
  return { userId: str(r, "user_id"), itemId: str(r, "item_id"), size: str(r, "size"), quantity: num(r.quantity) };
}

const FEE_COLUMNS = "id, title, kind, audience, amount_pence, due_on, how_to_pay, can_pay_in_parts, places, signup_by, closed_at, race_event_id, created_at";
const MEMBER_COLUMNS = "fee_id, user_id, status, amount_due_pence, amount_paid_pence, paid_on, method, says_paid_at, says_paid_how, reminded_at";

/** A club's fees with everyone on them, or null when the migration hasn't run. */
export async function loadFees(client: SupabaseClient, clubId: string): Promise<Fee[] | null> {
  const first = await client.from("fees").select(FEE_COLUMNS).eq("club_id", clubId).order("created_at", { ascending: false }).order("id");
  if (first.error) {
    if (isMissing(first.error)) return null;
    throw toError(first.error);
  }
  const rows = (first.data ?? []) as unknown as Json[];
  if (rows.length === 0) return [];
  // The link is named: fee_orders also joins fee_items to fees, and a bare fees(...) is then refused as ambiguous.
  const ofClub = <T,>(table: string, columns: string, order: string) => fetchAllPages<T>((a, b) =>
    client.from(table).select(`${columns}, fees!${table}_fee_id_fkey!inner(club_id)`).eq("fees.club_id", clubId).order(order).range(a, b) as unknown as PromiseLike<{ data: T[] | null; error: unknown }>);
  const [squads, people, items, members, orders] = await Promise.all([
    ofClub<Json>("fee_squads", "fee_id, squad_id", "fee_id"),
    ofClub<Json>("fee_people", "fee_id, user_id", "fee_id"),
    ofClub<Json>("fee_items", "id, fee_id, name, price_pence, sizes, position", "position"),
    ofClub<Json>("fee_members", MEMBER_COLUMNS, "user_id"),
    ofClub<Json>("fee_orders", "fee_id, user_id, item_id, size, quantity", "user_id"),
  ]);
  const raceIds = [...new Set(rows.map((r) => optStr(r.race_event_id)).filter((id): id is string => id !== null))];
  const raceNames = new Map<string, string>();
  if (raceIds.length > 0) {
    const races = await client.from("club_events").select("id, name").in("id", raceIds);
    // A race's name is extra: without it the fee reads "The race's crews".
    if (!races.error) for (const r of (races.data ?? []) as unknown as Json[]) raceNames.set(str(r, "id"), str(r, "name"));
  }
  const by = (list: Json[], id: string) => list.filter((r) => r.fee_id === id);
  return rows.map((r): Fee => {
    const id = str(r, "id");
    const raceEventId = optStr(r.race_event_id);
    const audience = r.audience === "squads" || r.audience === "people" ? r.audience : "club";
    return {
      id, title: str(r, "title"), kind: KINDS.find((k) => k === r.kind) ?? "group", audience,
      amountPence: optNum(r.amount_pence), dueOn: optStr(r.due_on), howToPay: optStr(r.how_to_pay), canPayInParts: r.can_pay_in_parts === true,
      places: optNum(r.places), signupBy: optStr(r.signup_by), closedAt: optStr(r.closed_at), raceEventId,
      raceName: raceEventId ? raceNames.get(raceEventId) ?? null : null, createdAt: str(r, "created_at"),
      squadIds: by(squads, id).map((x) => str(x, "squad_id")),
      peopleIds: by(people, id).map((x) => str(x, "user_id")),
      items: by(items, id).map(decodeItem).sort((a, b) => a.position - b.position),
      members: by(members, id).map(decodeMember),
      orders: by(orders, id).map(decodeOrder),
    };
  });
}

/** Everything the page needs, or null when the migration hasn't run. */
export async function loadPayments(client: SupabaseClient, clubId: string): Promise<PaymentsData | null> {
  const [fees, members, squads, session] = await Promise.all([
    loadFees(client, clubId), loadClubMembers(client, clubId), loadSquads(client, clubId), client.auth.getSession(),
  ]);
  if (fees === null) return null;
  const people = new Map<string, PayPerson>();
  for (const m of members) {
    people.set(m.id, { id: m.id, name: m.displayName, isRower: m.isRower, squadIds: squads.filter((s) => s.memberIds.includes(m.id)).map((s) => s.id), inClub: true });
  }
  // Someone who has left keeps their rows for the accounts, under their name.
  const gone = [...new Set(fees.flatMap((f) => f.members.map((m) => m.userId)))].filter((id) => !people.has(id));
  for (const [id, name] of await loadNames(client, gone)) people.set(id, { id, name, isRower: false, squadIds: [], inClub: false });
  return { fees, people, squads, myId: session.data.session?.user.id ?? "" };
}

/** Names for people on a fee who have left the club (their rows stay for the accounts). */
export async function loadNames(client: SupabaseClient, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await client.from("profiles").select("id, display_name").in("id", [...ids]);
  if (error) return new Map();
  return new Map(((data ?? []) as unknown as Json[]).map((r) => [str(r, "id"), str(r, "display_name")]));
}

// MARK: - Writes

/** Makes a fee (p_fee null) or changes one; returns its id. A new fee tells the people it's for. */
export async function saveFee(client: SupabaseClient, id: string | null, d: FeeDraft): Promise<string> {
  return (await call(client, "save_fee", {
    p_fee: id,
    p_title: d.title.trim(),
    p_kind: d.kind,
    p_amount_pence: d.kind === "pick" ? null : d.amountPence,
    p_due_on: d.dueOn,
    p_how_to_pay: d.howToPay.trim() === "" ? null : d.howToPay.trim(),
    p_can_pay_in_parts: d.canPayInParts,
    p_places: d.kind === "signup" ? d.places : null,
    p_signup_by: d.kind === "group" ? null : d.signupBy,
    p_squads: d.squadIds,
    p_items: d.kind === "pick" ? d.items.map((i) => ({ id: i.id, name: i.name.trim(), price_pence: i.pricePence, sizes: i.sizes })) : [],
    p_alert: id === null,
  })) as string;
}

export const closeFee = (client: SupabaseClient, fee: string) => call(client, "close_fee", { p_fee: fee }).then(() => undefined);
/** Deletes a fee nobody has paid (delete_fee refuses once someone has). */
export const deleteFee = (client: SupabaseClient, fee: string) => call(client, "delete_fee", { p_fee: fee }).then(() => undefined);
export const reopenFee = (client: SupabaseClient, fee: string) => call(client, "reopen_fee", { p_fee: fee }).then(() => undefined);

export function setFeeMember(client: SupabaseClient, fee: string, user: string, action: MemberAction,
  extra: { amountPence?: number | null; paidOn?: string | null; method?: string | null } = {}): Promise<void> {
  return call(client, "set_fee_member", {
    p_fee: fee, p_user: user, p_action: action, p_amount_pence: extra.amountPence ?? null, p_paid_on: extra.paidOn ?? null,
    p_method: extra.method?.trim() ? extra.method.trim() : null,
  }).then(() => undefined);
}

/** Adds people by name; returns how many were added. */
export const addFeePeople = (client: SupabaseClient, fee: string, users: string[]) =>
  call(client, "add_fee_people", { p_fee: fee, p_users: users }).then((n) => num(n));

/** Reminds everyone who owes (null) or the ones given; returns how many were reminded. */
export const remindFee = (client: SupabaseClient, fee: string, users: string[] | null = null) =>
  call(client, "remind_fee", { p_fee: fee, p_users: users }).then((n) => num(n));
