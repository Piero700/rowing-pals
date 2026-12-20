// The Payments page's rules (decision 137), apart from the page so they can be tested: what each status is called, what a
// fee adds up to, when it is All paid, the kit order's totals, the CSV and the line above Add fee.
import { dayDate, dayLabel, dayText } from "../rules/calendarRules";
import { countText } from "../shared/display";
import { penceText } from "./money";
import type { Fee, FeeKind, FeeMember, FeeStatus, MemberAction, PayPerson, PaySquad } from "./feeTypes";

/** The spec's words for each status. Declined is a sign-up's Not this time. */
export const STATUS_LABEL: Record<FeeStatus, string> = {
  owed: "Not paid",
  says_paid: "Says they’ve paid",
  part_paid: "Part paid",
  paid: "Paid",
  waived: "Waived",
  declined: "Not this time",
};

/** Who pays, as the New fee form and a fee's kicker say it. */
export const KIND_LABEL: Record<FeeKind, string> = {
  group: "Everyone in a group",
  signup: "Only those who sign up",
  pick: "What each person picks",
};

/** The examples beside each choice of Who pays. */
export const KIND_EXAMPLE: Record<FeeKind, string> = {
  group: "Membership",
  signup: "Tickets, camps",
  pick: "Kit",
};

/** The People table's filter chips, in order. */
export type PeopleFilter = "all" | "owed" | "says_paid" | "part_paid" | "paid" | "waived";
export const PEOPLE_FILTERS: { id: PeopleFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "owed", label: "Not paid" },
  { id: "says_paid", label: "Says they’ve paid" },
  { id: "part_paid", label: "Part paid" },
  { id: "paid", label: "Paid" },
  { id: "waived", label: "Waived" },
];
export const isPeopleFilter = (v: string | null): v is PeopleFilter => PEOPLE_FILTERS.some((f) => f.id === v);

/** Still to come in: owed, says they've paid (not yet checked) or part paid. */
export const isOutstanding = (m: FeeMember): boolean => m.status === "owed" || m.status === "says_paid" || m.status === "part_paid";
/** Reminded by remind_fee. */
export const isRemindable = (m: FeeMember): boolean => m.status === "owed" || m.status === "part_paid";
/** Everyone on the fee: a sign-up's Not this time isn't. */
export const onFee = (members: readonly FeeMember[]): FeeMember[] => members.filter((m) => m.status !== "declined");
/** What is still to come in from one person. */
export const leftToPay = (m: FeeMember): number => (isOutstanding(m) ? Math.max(0, m.duePence - m.paidPence) : 0);

export interface FeeSums {
  /** On the fee (not counting Not this time). */
  people: number;
  /** Paid or waived. */
  settled: number;
  notPaid: number;
  saysPaid: number;
  partPaid: number;
  paid: number;
  waived: number;
  /** Owed or part paid: who Remind reaches. */
  toRemind: number;
  owedPence: number;
  paidPence: number;
  /** All that's due, less anyone waived. */
  duePence: number;
}

export function feeSums(members: readonly FeeMember[]): FeeSums {
  const on = onFee(members);
  const count = (s: FeeStatus) => on.filter((m) => m.status === s).length;
  const counted = on.filter((m) => m.status !== "waived");
  return {
    people: on.length,
    settled: count("paid") + count("waived"),
    notPaid: count("owed"),
    saysPaid: count("says_paid"),
    partPaid: count("part_paid"),
    paid: count("paid"),
    waived: count("waived"),
    toRemind: on.filter(isRemindable).length,
    owedPence: on.reduce((s, m) => s + leftToPay(m), 0),
    paidPence: counted.reduce((s, m) => s + Math.min(m.paidPence, m.duePence), 0),
    duePence: counted.reduce((s, m) => s + m.duePence, 0),
  };
}

/** How many on a filter chip. */
export function filterCount(members: readonly FeeMember[], filter: PeopleFilter): number {
  const on = onFee(members);
  return filter === "all" ? on.length : on.filter((m) => m.status === filter).length;
}

export function filtered(members: readonly FeeMember[], filter: PeopleFilter): FeeMember[] {
  const on = onFee(members);
  return filter === "all" ? on : on.filter((m) => m.status === filter);
}

/** Whether a sign-up or kit order still takes answers: not closed, and its day not past. */
export function takesAnswers(fee: Fee, today: string): boolean {
  return fee.closedAt === null && (fee.signupBy === null || today <= fee.signupBy);
}

/** All paid: nothing left to come in from anyone, and nobody more can come onto it (a group fee adds joiners itself and
 *  moves back if one owes; a sign-up or kit order waits until it has closed). A fee nobody is on yet is Still owed. */
export function isAllPaid(fee: Fee, today: string): boolean {
  const sums = feeSums(fee.members);
  if (sums.people === 0 || sums.settled < sums.people) return false;
  return fee.kind === "group" || !takesAnswers(fee, today);
}

/** "Fri 11 Dec", or "Fri 29 Jan 2027" outside this year. */
export function dayWithYear(day: string, today: string): string {
  const d = dayDate(day);
  return d.getFullYear() === dayDate(today).getFullYear() ? dayLabel(d) : `${dayLabel(d)} ${d.getFullYear()}`;
}

/** The local day of a moment. */
const dayOf = (iso: string): string => dayText(new Date(iso));

/** The tag for when it's due: "Due Fri 11 Dec", or "Was due Fri 11 Dec" once that has passed with money still owed. */
export function dueTag(fee: Fee, today: string): { text: string; late: boolean } | null {
  if (fee.dueOn === null) return null;
  const late = fee.dueOn < today && feeSums(fee.members).owedPence > 0;
  return { text: `${late ? "Was due" : "Due"} ${dayWithYear(fee.dueOn, today)}`, late };
}

/** A sign-up's or a kit order's closing: "Sign up by Fri 15 Jan", "Closes Fri 11 Dec", "Closed Fri 11 Dec", "Closed". */
export function closingTag(fee: Fee, today: string): string | null {
  if (fee.closedAt !== null) return `Closed ${dayWithYear(dayOf(fee.closedAt), today)}`;
  if (fee.kind === "group" || fee.signupBy === null) return null;
  if (today > fee.signupBy) return `Closed ${dayWithYear(fee.signupBy, today)}`;
  return fee.kind === "signup" ? `Sign up by ${dayWithYear(fee.signupBy, today)}` : `Closes ${dayWithYear(fee.signupBy, today)}`;
}

/** Who a fee is for: "Whole club", "Senior men, Senior women", "Norwich Head crews". */
export function audienceText(fee: Fee, squads: readonly PaySquad[]): string {
  if (fee.audience === "people") return fee.raceName ? `${fee.raceName} crews` : "The race’s crews";
  if (fee.audience === "club" || fee.squadIds.length === 0) return "Whole club";
  const names = squads.filter((s) => fee.squadIds.includes(s.id)).map((s) => s.name);
  return names.length > 0 ? names.join(", ") : "Squads no longer in the club";
}

/** The When column: the day they said they paid, the day it was marked, or "Reminded Mon". */
export function whenText(m: FeeMember, today: string): string {
  if (m.status === "says_paid" && m.saysPaidAt) return dayWithYear(dayOf(m.saysPaidAt), today);
  if ((m.status === "paid" || m.status === "part_paid") && m.paidOn) return dayWithYear(m.paidOn, today);
  if (isRemindable(m) && m.remindedAt) {
    const day = dayDate(dayOf(m.remindedAt));
    const daysAgo = Math.round((dayDate(today).getTime() - day.getTime()) / 86_400_000);
    if (daysAgo === 0) return "Reminded today";
    return daysAgo > 0 && daysAgo < 7 ? `Reminded ${dayLabel(day).split(" ")[0]}` : `Reminded ${dayWithYear(dayText(day), today)}`;
  }
  return "";
}

/** The How column: what they said, or what was marked. */
export function howText(m: FeeMember): string {
  if (m.status === "says_paid") return m.saysPaidHow ?? "";
  if (m.status === "paid" || m.status === "part_paid") return m.method ?? "";
  return "";
}

/** "£120", or "£60 of £120" when part paid. */
export function amountText(m: FeeMember): string {
  return m.status === "part_paid" ? `${penceText(m.paidPence)} of ${penceText(m.duePence)}` : penceText(m.duePence);
}

/** The menu items under ⋯, in the spec's order. */
export type MenuItem = "not_yet" | "part_paid" | "waived" | "undo";
export const MENU_LABEL: Record<MenuItem, string> = { not_yet: "Not yet", part_paid: "Part paid", waived: "Waive", undo: "Undo" };

/** A row's buttons: Confirm or Mark paid beside it, and what ⋯ holds. A fee saved with Can pay in parts off has no Part paid,
 *  except to set right a row that is already part paid. */
export function rowActions(m: FeeMember, canPayInParts = true): { main: "confirm" | "mark" | null; menu: MenuItem[] } {
  const all = rowActionsAll(m);
  if (canPayInParts || m.status === "part_paid") return all;
  return { main: all.main, menu: all.menu.filter((item) => item !== "part_paid") };
}

/** Before Undo on a Paid or Part paid row: what it will clear. Null when nothing recorded is lost. */
export function undoQuestion(m: FeeMember, name: string, today: string): string | null {
  if (m.status !== "paid" && m.status !== "part_paid") return null;
  const parts = [`${penceText(m.paidPence)} paid`];
  if (m.paidOn) parts.push(`on ${dayWithYear(m.paidOn, today)}`);
  if (m.method) parts.push(`by ${m.method.toLowerCase()}`);
  return `Undo ${name}’s payment? ${parts.join(" ")} will be cleared, and they’ll owe ${penceText(m.duePence)} again.`;
}

function rowActionsAll(m: FeeMember): { main: "confirm" | "mark" | null; menu: MenuItem[] } {
  switch (m.status) {
    case "says_paid":
      return { main: "confirm", menu: ["not_yet", "part_paid", "waived", "undo"] };
    case "owed":
      return { main: "mark", menu: m.duePence > 0 ? ["part_paid", "waived"] : ["waived"] };
    case "part_paid":
      return { main: "mark", menu: ["part_paid", "waived", "undo"] };
    case "paid":
      return { main: null, menu: m.duePence > 0 ? ["part_paid", "waived", "undo"] : ["waived", "undo"] };
    case "waived":
      return { main: null, menu: ["undo"] };
    default:
      return { main: null, menu: [] };
  }
}

/** What set_fee_member does for a menu item that needs no more answers. */
export const DIRECT_ACTION: Partial<Record<MenuItem, MemberAction>> = { not_yet: "not_yet", waived: "waived", undo: "undo" };

/** Status order down the People table: what needs the treasurer first. */
const STATUS_ORDER: FeeStatus[] = ["says_paid", "part_paid", "owed", "paid", "waived", "declined"];

export function sortMembers(members: readonly FeeMember[], nameOf: (id: string) => string): FeeMember[] {
  return [...members].sort((a, b) =>
    STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)
    || nameOf(a.userId).localeCompare(nameOf(b.userId), "en-GB", { sensitivity: "base" }));
}

// MARK: - Kit orders

/** "XS–XL", "M", or "One size". */
export function sizesText(sizes: readonly string[]): string {
  if (sizes.length === 0) return "One size";
  return sizes.length === 1 ? sizes[0] : `${sizes[0]}–${sizes[sizes.length - 1]}`;
}

export const ONE_SIZE = "One size";

export interface OrderTable {
  /** The size columns, in the items' own order; "One size" last when an item has none. */
  sizes: string[];
  rows: { itemId: string; name: string; pricePence: number; counts: Map<string, number>; total: number; costPence: number }[];
  totals: { counts: Map<string, number>; total: number; costPence: number };
}

/** The Order tab: every item by size, added up, for the supplier. */
export function orderTable(fee: Fee): OrderTable {
  const sizes: string[] = [];
  let oneSize = false;
  for (const item of fee.items) {
    if (item.sizes.length === 0) oneSize = true;
    for (const s of item.sizes) if (!sizes.includes(s)) sizes.push(s);
  }
  if (oneSize) sizes.push(ONE_SIZE);
  const totals = { counts: new Map<string, number>(), total: 0, costPence: 0 };
  const rows = [...fee.items].sort((a, b) => a.position - b.position).map((item) => {
    const counts = new Map<string, number>();
    for (const line of fee.orders) {
      if (line.itemId !== item.id) continue;
      const size = line.size === "" ? ONE_SIZE : line.size;
      counts.set(size, (counts.get(size) ?? 0) + line.quantity);
      totals.counts.set(size, (totals.counts.get(size) ?? 0) + line.quantity);
    }
    const total = [...counts.values()].reduce((s, n) => s + n, 0);
    totals.total += total;
    totals.costPence += total * item.pricePence;
    return { itemId: item.id, name: item.name, pricePence: item.pricePence, counts, total, costPence: total * item.pricePence };
  });
  return { sizes, rows, totals };
}

/** The Order tab as text to paste into an email: tab-separated, so it lands in a table. */
export function orderText(table: OrderTable): string {
  const head = ["Item", "Price", ...table.sizes, "Total", "Cost"];
  const lines = table.rows.map((r) => [r.name, penceText(r.pricePence), ...table.sizes.map((s) => String(r.counts.get(s) ?? 0)), String(r.total), penceText(r.costPence)]);
  const foot = ["Total", "", ...table.sizes.map((s) => String(table.totals.counts.get(s) ?? 0)), String(table.totals.total), penceText(table.totals.costPence)];
  return [head, ...lines, foot].map((l) => l.join("\t")).join("\n");
}

/** What one person ordered: "All-in-one M × 2, Club hoodie L". */
export function orderedText(fee: Fee, userId: string): string {
  return fee.orders
    .filter((o) => o.userId === userId)
    .map((o) => {
      const item = fee.items.find((i) => i.id === o.itemId);
      const name = item?.name ?? "Item";
      return `${name}${o.size ? ` ${o.size}` : ""}${o.quantity > 1 ? ` × ${o.quantity}` : ""}`;
    })
    .join(", ");
}

// MARK: - The list, the squad filter and the CSV

/** Whether a fee is for anyone in the squad (a whole-club fee is). */
export function feeTouchesSquad(fee: Fee, squad: PaySquad): boolean {
  if (fee.audience === "club") return true;
  if (fee.audience === "squads" && fee.squadIds.includes(squad.id)) return true;
  return fee.members.some((m) => squad.memberIds.includes(m.userId)) || fee.peopleIds.some((id) => squad.memberIds.includes(id));
}

/** Still owed first by when it's due (soonest, then none), All paid newest first. */
export function sortFees(fees: readonly Fee[], paid: boolean): Fee[] {
  return [...fees].sort((a, b) => {
    if (paid) return b.createdAt.localeCompare(a.createdAt);
    const ad = a.dueOn ?? "9999-12-31";
    const bd = b.dueOn ?? "9999-12-31";
    return ad.localeCompare(bd) || b.createdAt.localeCompare(a.createdAt);
  });
}

/** One value as a CSV holds it. Text a spreadsheet would run as a formula ("=…", "+…") is marked as text. */
function csvCell(value: string | number): string {
  const text = typeof value === "number" ? String(value) : /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const poundsCell = (pence: number) => (pence / 100).toFixed(2);

/** Every fee and everyone on it, for the club's accounts. Amounts are in pounds as plain numbers so a spreadsheet adds them. */
export function feesCsv(fees: readonly Fee[], nameOf: (id: string) => string): string {
  const head = ["Fee", "Name", "Status", "Owed (£)", "Paid (£)", "Paid on", "How", "Said they’d paid on", "How they said", "Ordered"];
  const lines: (string | number)[][] = [head];
  for (const fee of fees) {
    for (const m of sortMembers(fee.members, nameOf)) {
      lines.push([
        fee.title, nameOf(m.userId), STATUS_LABEL[m.status], poundsCell(m.duePence), poundsCell(m.paidPence), m.paidOn ?? "",
        m.method ?? "", m.saysPaidAt ? dayOf(m.saysPaidAt) : "", m.saysPaidHow ?? "", fee.kind === "pick" ? orderedText(fee, m.userId) : "",
      ]);
    }
  }
  // The mark at the start tells Excel the file is UTF-8, so names read right.
  return `﻿${lines.map((l) => l.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** Delete fee is offered only while nobody has any money recorded against it: no one Paid, Part paid or Says they've paid
 *  (Waived and Not this time don't count). Once someone has, it can only be closed. delete_fee checks the same. */
export function canDeleteFee(fee: Fee): boolean {
  return !fee.members.some((m) => m.status === "paid" || m.status === "part_paid" || m.status === "says_paid" || m.paidPence > 0);
}

// MARK: - New fee

/** The rowers a new fee reaches: every rower in the club, or in the squads ticked; not the admin making it (they get no alert). */
export function audienceIds(people: Iterable<PayPerson>, squadIds: readonly string[], squads: readonly PaySquad[], myId: string): string[] {
  const inSquads = new Set(squads.filter((s) => squadIds.includes(s.id)).flatMap((s) => s.memberIds));
  return [...people].filter((p) => p.inClub && p.isRower && p.id !== myId && (squadIds.length === 0 || inSquads.has(p.id))).map((p) => p.id);
}

/** The line above Add fee or Save changes: who will be told. */
export function feeNotifySummary(s: {
  isNew: boolean; kind: FeeKind; rowers: number; squadNames: readonly string[]; amountPence: number | null;
  /** Editing: the amount it had. */
  oldAmountPence?: number | null;
  /** The admin making it is one of the rowers it covers: on a group fee they owe it too, without an alert. */
  includesMe?: boolean;
}): string {
  if (!s.isNew) {
    if (s.kind !== "pick" && s.amountPence !== null && s.oldAmountPence !== undefined && s.oldAmountPence !== s.amountPence) {
      return `Those who haven’t paid anything will owe ${penceText(s.amountPence)} · no one is notified`;
    }
    return "No one is notified";
  }
  const meToo = s.kind === "group" && s.includesMe === true;
  if (s.rowers === 0) return meToo ? "Only you are on it · no one is notified" : "No one is notified";
  const who = `${countText(s.rowers, "rower")} (${s.squadNames.length === 0 ? "whole club" : s.squadNames.join(", ")})`;
  const get = s.rowers === 1 ? "gets" : "get";
  switch (s.kind) {
    case "group":
      return `${who} ${get} an alert that they owe ${s.amountPence === null ? "it" : penceText(s.amountPence)}${meToo ? " · you’re on it too" : ""}`;
    case "signup":
      return `${who} ${get} an alert asking if they want a place`;
    case "pick":
      return `${who} ${get} an alert asking what they’d like to order`;
  }
}

/** Sizes as typed: "XS, S, M, L, XL" → ["XS", "S", "M", "L", "XL"]; blank is one size. */
export function parseSizes(text: string): string[] {
  const seen: string[] = [];
  for (const s of text.split(/[,/]/).map((x) => x.trim()).filter(Boolean)) if (!seen.includes(s)) seen.push(s);
  return seen;
}
