// What the Fleet shows, worked out from the data (decision 137): condition words, Next used, the filters, the
// crewing choice and the Needs doing lines for open damage reports.
import { dayLabel, time } from "../rules/calendarRules";
import { label } from "../rules/boatType";
import type { BoatType } from "../rules/boatType";
import type { DamageReport, FleetCondition, FleetItem, FleetUse } from "./fleetService";

/** A boat crewed within this many days counts as crewed soon (Needs doing). */
export const CREWED_SOON_DAYS = 7;
/** The damage report's heading keeps to this many characters of what's wrong. */
export const SHORT_WHAT_MAX = 40;

export const CONDITION_LABELS: Record<FleetCondition, string> = { ok: "OK", attention: "Damage reported", out: "Out of action" };
export const CONDITIONS: readonly FleetCondition[] = ["ok", "attention", "out"];

export type Tone = "ok" | "warn" | "bad";

/** What the Condition column says, and in which colour. Oars with a note say what's wrong ("1 blade cracked"). */
export function conditionText(item: Pick<FleetItem, "kind" | "condition" | "conditionNote">): { text: string; tone: Tone } {
  if (item.condition === "ok") return { text: CONDITION_LABELS.ok, tone: "ok" };
  if (item.condition === "out") return { text: CONDITION_LABELS.out, tone: "bad" };
  if (item.kind === "oars" && item.conditionNote) return { text: item.conditionNote, tone: "warn" };
  return { text: CONDITION_LABELS.attention, tone: "bad" };
}

/** Boats first, then oars, each in the club's order. */
export function ordered(items: readonly FleetItem[]): FleetItem[] {
  return [...items].sort((a, b) => (a.kind === b.kind ? a.position - b.position || a.name.localeCompare(b.name, "en-GB") : a.kind === "boat" ? -1 : 1));
}

/** Each item's outings, soonest first. */
export function usesByItem(uses: readonly FleetUse[]): Map<string, FleetUse[]> {
  const out = new Map<string, FleetUse[]>();
  for (const use of [...uses].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())) out.set(use.itemId, [...(out.get(use.itemId) ?? []), use]);
  return out;
}

/** "Sat 19 Dec · UT2 paddle". */
export const useText = (use: Pick<FleetUse, "startsAt" | "title">): string => `${dayLabel(use.startsAt)} · ${use.title}`;

/** The Next used cell: a day, "–" for a boat with none (or out of action), nothing for oars. */
export function nextUsedText(item: FleetItem, uses: ReadonlyMap<string, FleetUse[]>): string {
  if (item.kind === "oars") return "";
  const next = uses.get(item.id)?.[0];
  if (item.condition === "out" || !next) return "–";
  return dayLabel(next.startsAt);
}

/** The Type filter: All, each type of boat the club has, and Oars. */
export function typeOptions(items: readonly FleetItem[]): { id: string; name: string }[] {
  const types = [...new Set(items.filter((i) => i.kind === "boat" && i.boatType).map((i) => i.boatType!))].sort((a, b) => a.localeCompare(b, "en-GB", { numeric: true }));
  return [{ id: "all", name: "All" }, ...types.map((t) => ({ id: `type:${t}`, name: t })), ...(items.some((i) => i.kind === "oars") ? [{ id: "oars", name: "Oars" }] : [])];
}

export function matchesType(item: FleetItem, filter: string): boolean {
  if (filter === "all") return true;
  if (filter === "oars") return item.kind === "oars";
  return item.kind === "boat" && `type:${item.boatType ?? ""}` === filter;
}

export const needsAttention = (item: FleetItem): boolean => item.condition !== "ok";

/** "Bow rigger loose" from "Bow rigger loose. A bolt is missing…": the first sentence, kept short. */
export function shortWhat(what: string): string {
  const first = what.trim().split(/(?<=[.!?])\s|\n/)[0].replace(/[.!?]$/, "").trim();
  return first.length > SHORT_WHAT_MAX ? `${first.slice(0, SHORT_WHAT_MAX - 1).trimEnd()}…` : first;
}

/** "Reported by Ann Ash · Thu 17 Dec, 08:12, after Water outing". */
export function reportedLine(report: DamageReport, names: ReadonlyMap<string, string>, practiceTitles: ReadonlyMap<string, string>): string {
  const who = (report.reportedBy && names.get(report.reportedBy)) || "a former member";
  const after = report.practiceId ? practiceTitles.get(report.practiceId) : undefined;
  return `Reported by ${who} · ${dayLabel(report.createdAt)}, ${time(report.createdAt)}${after ? `, after ${after}` : ""}`;
}

/** Whether a fleet boat's type is the crew's ("8+" for an eight). */
export function sameType(item: Pick<FleetItem, "boatType">, type: BoatType): boolean {
  const t = (item.boatType ?? "").replace(/\s+/g, "").replace(/−/g, "-").toLowerCase();
  return t === type.toLowerCase() || t === label(type).toLowerCase();
}

export interface BoatChoice {
  id: string;
  /** "Wensum · 8+ · Out of action". */
  text: string;
  /** Out of action: shown, never picked. */
  disabled: boolean;
}

/** The fleet's boats for crewing: the crew's type first, out-of-action ones shown and not choosable. */
export function boatChoices(items: readonly FleetItem[], type: BoatType): BoatChoice[] {
  const boats = ordered(items).filter((i) => i.kind === "boat");
  const first = [...boats.filter((b) => sameType(b, type)), ...boats.filter((b) => !sameType(b, type))];
  return first.map((b) => ({
    id: b.id,
    text: [b.name, b.boatType, b.condition === "ok" ? null : CONDITION_LABELS[b.condition]].filter(Boolean).join(" · "),
    disabled: b.condition === "out",
  }));
}

/** The flag on a crew whose boat is out of action, or null. */
export function outFlag(fleetItemId: string | null | undefined, items: readonly Pick<FleetItem, "id" | "name" | "condition">[] | null): string | null {
  if (!fleetItemId || !items) return null;
  const item = items.find((i) => i.id === fleetItemId);
  return item && item.condition === "out" ? `${item.name} is out of action` : null;
}

// MARK: - Needs doing

/** One open damage report as a Needs doing line, as plain data. */
export interface DamageNeedLine {
  /** Unique and stable while the report is open. */
  key: string;
  reportId: string;
  itemId: string;
  itemName: string;
  what: string;
  reportedAt: Date;
  /** Marked out of action and not yet fixed. */
  out: boolean;
  /** The next outing it's crewed for, if any. */
  nextUse: FleetUse | null;
  /** That outing is within CREWED_SOON_DAYS. */
  crewedSoon: boolean;
  /** "Wensum: damage reported, crewed for Sat 19 Dec". */
  text: string;
  /** Where it's dealt with. */
  link: string;
}

/** Open damage reports, the ones crewed soonest first; an item with two open reports is one line (its newest). */
export function damageNeeds(items: readonly FleetItem[], openReports: readonly DamageReport[], uses: readonly FleetUse[], now: Date): DamageNeedLine[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const next = usesByItem(uses);
  const soon = now.getTime() + CREWED_SOON_DAYS * 24 * 60 * 60 * 1000;
  const seen = new Set<string>();
  const lines: DamageNeedLine[] = [];
  for (const report of [...openReports].filter((r) => r.resolvedAt === null).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const item = byId.get(report.itemId);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    const out = report.resolution === "out" || item.condition === "out";
    const nextUse = next.get(item.id)?.[0] ?? null;
    const crewedSoon = nextUse !== null && nextUse.startsAt.getTime() <= soon;
    const state = out ? "out of action" : "damage reported";
    lines.push({
      key: `damage:${report.id}`,
      reportId: report.id, itemId: item.id, itemName: item.name, what: report.what, reportedAt: report.createdAt, out, nextUse, crewedSoon,
      text: `${item.name}: ${state}${nextUse ? `, crewed for ${dayLabel(nextUse.startsAt)}` : ""}`,
      link: fleetLink(item.id),
    });
  }
  return lines.sort((a, b) => (a.nextUse?.startsAt.getTime() ?? Infinity) - (b.nextUse?.startsAt.getTime() ?? Infinity) || b.reportedAt.getTime() - a.reportedAt.getTime());
}

/** The Fleet, or one boat or oars on it. */
export const fleetLink = (itemId?: string | null): string => (itemId ? `/boats/fleet/${itemId}` : "/boats/fleet");
