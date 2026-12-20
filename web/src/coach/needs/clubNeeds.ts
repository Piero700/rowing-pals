// Needs doing's club jobs (decision 137, draft A): the lines Payments, Races, the Fleet and Safety work out, made into the
// page's own `NeedLine`s so they group, tick and get assigned like every other line. Each part gives plain data; this file
// only says how it reads on This week. The reads are in `clubNeedsService.ts`.
import type { FeeNeedLine } from "../payments/feeNeeds";
import type { RaceNeedLine } from "../races/raceModel";
import type { DamageNeedLine } from "../fleet/fleetRules";
import type { FleetItem, DamageReport } from "../fleet/fleetService";
import type { OutingInput } from "../safety/safetyNeeds";
import { categoryOf, type SafetyCategory, type SafetyNeedLine } from "../safety/safetyRules";
import { links } from "../calendar/calendarLinks";
import { lookOf } from "../calendar/v2/weekAgenda";
import { dayLabel, dayText } from "../rules/calendarRules";
import type { NeedFact, NeedLine, NeedsWeekData } from "./needsYouRules";

/** The round mark beside each kind of club line, as draft A draws it. */
export const CLUB_BADGES = { fee: "£", race: "R", damage: "!", safety: "S" } as const;

/** A damage report's own words, cut short enough for one line. */
export const WHAT_MAX = 60;

const clip = (text: string, max: number): string => {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`;
};

/** Overdue fees ("Remind the 6") and people who say they've paid ("Check payments"). */
export function feeNeedsToLines(fees: readonly FeeNeedLine[]): NeedLine[] {
  return fees.map((f): NeedLine => ({
    kind: f.kind, key: f.key, stamp: f.stamp, name: f.title, text: f.text, group: null, facts: [], badge: CLUB_BADGES.fee,
    fix: f.action === "remind" ? "remindFee" : "open", fixLabel: f.actionLabel, to: f.to, feeId: f.feeId, userIds: f.userIds,
  }));
}

/** Entries closing within 14 days with crews not entered, and crews with rowers missing a British Rowing number. */
export function raceNeedsToLines(races: readonly RaceNeedLine[]): NeedLine[] {
  return races.map((r): NeedLine => ({
    kind: r.kind, key: r.key, stamp: r.stamp, name: r.name, text: r.text, group: null, facts: [], badge: CLUB_BADGES.race,
    fix: "open", fixLabel: r.fixLabel, to: r.link,
  }));
}

/** "Wensum (8+)": the boat's name and type, or the oars' name. */
function itemName(line: DamageNeedLine, item: FleetItem | undefined): string {
  return item?.kind === "boat" && item.boatType ? `${line.itemName} (${item.boatType})` : line.itemName;
}

/** Open damage reports: "Damage reported by Ann Ash · bow rigger loose · crewed for Sat 19 Dec", with Open report. */
export function damageNeedsToLines(
  damage: readonly DamageNeedLine[], items: readonly FleetItem[], reports: readonly DamageReport[], names: ReadonlyMap<string, string>,
): NeedLine[] {
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const reportsById = new Map(reports.map((r) => [r.id, r]));
  return damage.map((d): NeedLine => {
    const by = reportsById.get(d.reportId)?.reportedBy;
    const who = by ? names.get(by) : undefined;
    const state = d.out ? "Out of action" : who ? `Damage reported by ${who}` : "Damage reported";
    const parts = [state, clip(d.what, WHAT_MAX), ...(d.nextUse ? [`crewed for ${dayLabel(d.nextUse.startsAt)}`] : [])];
    return {
      kind: "damage", key: d.key, stamp: `${d.out ? "out" : "open"}|${d.nextUse ? `${d.nextUse.boatId}@${dayText(d.nextUse.startsAt)}` : ""}`,
      name: itemName(d, itemsById.get(d.itemId)), text: parts.join(" · "), group: null, facts: [], badge: CLUB_BADGES.damage,
      fix: "open", fixLabel: "Open report", to: d.link,
    };
  });
}

/** The week's outings still to come, as Safety asks for them: who is coming and who each is for (rowers only). */
export function safetyOutings(data: NeedsWeekData, now: Date): (OutingInput & { squadIds: readonly string[] })[] {
  const rowers = new Set(data.members.map((m) => m.id));
  const withBoats = new Set(data.water.sessions.flatMap((s) => (s.practiceId ? [s.practiceId] : [])));
  const seen = new Set<string>();
  const outings: (OutingInput & { squadIds: readonly string[] })[] = [];
  for (const week of [data.shownWeek, data.nextWeek]) {
    for (const p of week.practices) {
      if (seen.has(p.id) || p.cancelled || p.startsAt <= now) continue;
      if (lookOf(p) !== "outing" && !withBoats.has(p.id)) continue;
      seen.add(p.id);
      const audience = [...(week.audiences[p.id] ?? [])].filter((id) => rowers.has(id));
      const coming = (week.responses[p.id] ?? []).filter((r) => r.answer === "going" && rowers.has(r.userId)).map((r) => r.userId);
      outings.push({ id: p.id, title: p.title?.trim() || "Outing", startsAt: p.startsAt, comingIds: coming, audienceIds: audience, squadIds: p.squadIds });
    }
  }
  return outings;
}

/** Each rower's category for the club's safety rules; anyone unknown counts as a novice, as Safety does. */
export function categoriesOf(data: NeedsWeekData): (userId: string) => SafetyCategory {
  const byId = new Map(data.members.map((m) => [m.id, categoryOf(m.category)]));
  return (userId) => byId.get(userId) ?? "novice";
}

/** What an outing's card on the week says (draft A): "No launch driver", "2 with no swim test". */
export function safetyCardNote(s: Pick<SafetyNeedLine, "kind" | "noSwimTest" | "noCapsizeDrill">): string {
  if (s.kind === "launchDriver") return "No launch driver";
  return s.noSwimTest.length > 0 ? `${s.noSwimTest.length} with no swim test` : `${s.noCapsizeDrill.length} with no capsize drill`;
}

/** Each session's card notes from the lines still open (not ticked), by practice. */
export function cardNotes(lines: readonly NeedLine[], ticked: (line: NeedLine) => boolean): Map<string, string> {
  const notes = new Map<string, string[]>();
  for (const l of lines) {
    if (!l.cardNote || !l.practiceId || ticked(l)) continue;
    notes.set(l.practiceId, [...(notes.get(l.practiceId) ?? []), l.cardNote]);
  }
  return new Map([...notes].map(([id, n]) => [id, n.join(" · ")]));
}

/** Rowers coming without a needed swim test or capsize drill (See who), and outings with no launch driver (Pick a driver). */
export function safetyNeedsToLines(safety: readonly SafetyNeedLine[], data: NeedsWeekData, squadsOf: ReadonlyMap<string, readonly string[]>): NeedLine[] {
  const names = new Map(data.members.map((m) => [m.id, m.displayName]));
  const listed = (ids: readonly string[]) => ids.map((id) => names.get(id) ?? "Someone").sort((a, b) => a.localeCompare(b, "en-GB")).join(", ");
  return safety.map((s): NeedLine => {
    const facts: NeedFact[] = [
      ...(s.noSwimTest.length > 0 ? [{ label: "No swim test", value: listed(s.noSwimTest), tone: "warn" as const }] : []),
      ...(s.noCapsizeDrill.length > 0 ? [{ label: "No capsize drill", value: listed(s.noCapsizeDrill), tone: "warn" as const }] : []),
    ];
    return {
      kind: s.kind, key: s.key, stamp: s.stamp, name: s.title, text: s.text, group: null, facts, badge: CLUB_BADGES.safety,
      practiceId: s.practiceId, cardNote: safetyCardNote(s), aboutDay: s.startsAt, aboutKind: "water", squadIds: squadsOf.get(s.practiceId) ?? [],
      fix: "open", fixLabel: s.action, to: s.kind === "safetyTests" ? links.session(s.practiceId, "coming") : links.session(s.practiceId),
    };
  });
}
