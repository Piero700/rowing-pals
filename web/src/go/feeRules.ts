import { dayName } from "./goData";
import { poundsText } from "./money";

export type FeeKind = "group" | "signup" | "pick";
export type FeeStatus = "owed" | "says_paid" | "part_paid" | "paid" | "waived" | "declined";

/** The rower's own row on a fee. */
export interface MyFeeRow {
  status: FeeStatus;
  duePence: number;
  paidPence: number;
  paidOn: string | null;
  saysPaidHow: string | null;
}

/** A fee as the rower sees it: what it is, and their own row (null before they answer a sign-up or order). */
export interface MyFee {
  id: string;
  title: string;
  kind: FeeKind;
  audience: "club" | "squads" | "people";
  /** Each, in pence; null for a kit order, where each person owes what they pick. */
  amountPence: number | null;
  dueOn: string | null;
  howToPay: string | null;
  canPayInParts: boolean;
  places: number | null;
  /** Sign up by, or the day a kit order closes. */
  signupBy: string | null;
  closed: boolean;
  raceEventId: string | null;
  /** In its audience, named on it, or already with a row. An admin sees every fee; only these are theirs. */
  forMe: boolean;
  mine: MyFeeRow | null;
  /** Places taken on a sign-up with a limit. */
  taken: number | null;
}

/** As the database's fee_audience_has: named on it, or a rower in the whole club or one of its squads. */
export function isForMe(
  fee: { audience: MyFee["audience"]; squadIds: string[] },
  me: { hasRow: boolean; named: boolean; isRower: boolean; mySquads: string[] },
): boolean {
  if (me.hasRow || me.named) return true;
  if (!me.isRower) return false;
  if (fee.audience === "club") return true;
  return fee.audience === "squads" && fee.squadIds.some((s) => me.mySquads.includes(s));
}

export const leftToPay = (mine: MyFeeRow): number => Math.max(0, mine.duePence - mine.paidPence);

/** Still taking sign-ups or orders: not closed, and not past its day. */
export const isOpen = (fee: Pick<MyFee, "closed" | "signupBy">, today: string): boolean =>
  !fee.closed && (fee.signupBy === null || fee.signupBy >= today);

export function placesLeft(fee: Pick<MyFee, "places" | "taken">): number | null {
  return fee.places === null ? null : Math.max(0, fee.places - (fee.taken ?? 0));
}

/** "6 places left", "1 place left", "No places left". */
export function placesText(left: number): string {
  if (left <= 0) return "No places left";
  return left === 1 ? "1 place left" : `${left} places left`;
}

const hasPaidSome = (mine: MyFeeRow | null) =>
  mine !== null && (mine.paidPence > 0 || mine.status === "paid" || mine.status === "part_paid" || mine.status === "waived");

/** I’ve paid: while they still owe something. */
export const canSayPaid = (fee: Pick<MyFee, "mine">): boolean =>
  fee.mine !== null && (fee.mine.status === "owed" || fee.mine.status === "part_paid") && leftToPay(fee.mine) > 0;

/** I want a place / Not this time: a sign-up still open, before they have paid anything. */
export const canAnswerSignup = (fee: MyFee, today: string): boolean =>
  fee.kind === "signup" && fee.forMe && isOpen(fee, today) && !hasPaidSome(fee.mine) && fee.mine?.status !== "says_paid";

/** A kit order can be changed until it closes, while nothing has been paid for it. */
export const canChangeOrder = (fee: MyFee, today: string): boolean =>
  fee.kind === "pick" && fee.forMe && isOpen(fee, today) && !hasPaidSome(fee.mine);

/** "Was due Fri 11 Dec" or "Due Fri 11 Dec". */
export function dueText(dueOn: string | null, today: string): string | null {
  if (!dueOn) return null;
  return dueOn < today ? `Was due ${dayName(dueOn)}` : `Due ${dayName(dueOn)}`;
}

export const isOverdue = (fee: Pick<MyFee, "dueOn">, today: string): boolean => fee.dueOn !== null && fee.dueOn < today;

/** The first line of the club's How to pay, short enough for a card. */
export function firstLine(text: string | null, max = 80): string | null {
  const line = text?.split("\n").map((l) => l.trim()).find(Boolean);
  if (!line) return null;
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** The rower's own status, in the fee words (Paid / Not paid / Part paid / Waived). */
export function statusText(fee: Pick<MyFee, "kind" | "mine">): string {
  const mine = fee.mine;
  if (!mine) return fee.kind === "signup" ? "Not answered" : fee.kind === "pick" ? "Not ordered" : "Not paid";
  switch (mine.status) {
    case "owed":
      return "Not paid";
    case "says_paid":
      return "You said you’ve paid";
    case "part_paid":
      return `Part paid · ${poundsText(mine.paidPence)} of ${poundsText(mine.duePence)}`;
    case "paid":
      return mine.paidOn ? `Paid · ${dayName(mine.paidOn)}` : "Paid";
    case "waived":
      return "Waived";
    case "declined":
      return "Not this time";
  }
}

/** One line in an order: an item, a size ("" for one size) and how many. */
export interface OrderLine {
  itemId: string;
  size: string;
  quantity: number;
}

export interface FeeItem {
  id: string;
  name: string;
  pricePence: number;
  sizes: string[];
}

export function orderTotal(items: FeeItem[], lines: OrderLine[]): number {
  return lines.reduce((sum, l) => sum + (items.find((i) => i.id === l.itemId)?.pricePence ?? 0) * Math.max(0, l.quantity), 0);
}

/** Why an order can't be sent yet, or null. */
export function orderProblem(items: FeeItem[], lines: OrderLine[]): string | null {
  for (const l of lines) {
    const item = items.find((i) => i.id === l.itemId);
    if (item && l.quantity > 0 && item.sizes.length > 0 && !item.sizes.includes(l.size)) return `Choose a size for ${item.name}.`;
  }
  return null;
}

/** The lines to send: only those with a quantity, one per item and size. */
export function orderToSend(items: FeeItem[], lines: OrderLine[]): { item_id: string; size: string; quantity: number }[] {
  const merged = new Map<string, OrderLine>();
  for (const l of lines) {
    const item = items.find((i) => i.id === l.itemId);
    if (!item || l.quantity <= 0) continue;
    const size = item.sizes.length > 0 ? l.size : "";
    const key = `${l.itemId}|${size}`;
    const had = merged.get(key);
    merged.set(key, { itemId: l.itemId, size, quantity: (had?.quantity ?? 0) + l.quantity });
  }
  return [...merged.values()].map((l) => ({ item_id: l.itemId, size: l.size, quantity: l.quantity }));
}
