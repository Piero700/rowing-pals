// Port of Features/Calendar/RowerCalendarRules.swift (decisions 115, 118, 123): how the rower's month with
// the week opened reads, and what the wide Calendar's detail pane shows before the rower picks something.

import type {
  AppRoute,
  ClubEvent,
  Practice,
  PracticeAnswer,
  RegisterMark,
  RowerChipMark,
  RowerDayChipModel,
  WaterSession,
} from "./calendarTypes";
import { kindHasPlan, markAttended, markCounted } from "./calendarTypes";
import { dayText } from "./calendarRules";
import { standalone } from "./practiceFold";

/** The most chips a day of the open week shows before "+1". */
export const maxChips = 3;

/** A dumbbell for weights and mixed sessions, a wave for water, a stopwatch for the rest. */
export function icon(practice: Pick<Practice, "kind" | "title">): "dumbbell" | "water" | "stopwatch" {
  if (kindHasPlan(practice.kind)) return "dumbbell";
  if (practice.title?.toLowerCase().includes("water")) return "water";
  return "stopwatch";
}

/** The register's mark wins once it's taken; before that the rower's answer; a past session with
 * neither shows no mark (it can't be answered any more). */
export function mark(answer: PracticeAnswer | null, attendance: RegisterMark | null, isPast: boolean): RowerChipMark {
  if (attendance) {
    if (markAttended(attendance)) return { type: "attended" };
    return markCounted(attendance) ? { type: "missed" } : { type: "none" };
  }
  if (answer === "going") return { type: "available" };
  if (answer === "cant") return { type: "cant" };
  return { type: isPast ? "none" : "open" };
}

/** The chips a day shows, and how many more there are ("+1"). */
export function visible(chips: RowerDayChipModel[], max: number = maxChips): { shown: RowerDayChipModel[]; overflow: number } {
  return { shown: chips.slice(0, max), overflow: Math.max(0, chips.length - max) };
}

/** Races first (they last all day), then the sessions by start time. */
export function orderedChips(races: RowerDayChipModel[], timed: [Date, RowerDayChipModel][]): RowerDayChipModel[] {
  const sorted = [...timed].sort((a, b) => a[0].getTime() - b[0].getTime()).map((t) => t[1]);
  return [...races, ...sorted];
}

/** The next practice that has not finished (so one under way still counts), else the next race
 * or event that has not finished, else the next water session of its own; null when nothing is coming up. */
export function defaultDetail(
  practices: Practice[],
  water: WaterSession[],
  events: ClubEvent[],
  now: Date,
): AppRoute | null {
  const byStart = <T extends { startsAt: Date }>(items: T[]) =>
    items.reduce<T | null>((best, item) => (best === null || item.startsAt < best.startsAt ? item : best), null);

  const practice = byStart(practices.filter((p) => !p.cancelled && p.endsAt > now));
  if (practice) return { kind: "practice", id: practice.id };

  const today = dayText(now);
  const event = events
    .filter((e) => e.lastDay >= today)
    .reduce<ClubEvent | null>((best, e) => {
      if (best === null) return e;
      return `${e.firstDay}|${e.lastDay}` < `${best.firstDay}|${best.lastDay}` ? e : best;
    }, null);
  if (event) return { kind: "event", id: event.id };

  // A session planned for an open practice opens with that practice, never on its own (decision 123).
  const session = byStart(standalone(water, practices).filter((w) => w.endsAt > now));
  if (session) return { kind: "rowerWaterSession", id: session.id };
  return null;
}

// MARK: - Boats inside the practice (decision 123; RowerCalendarViewModel.WaterRow, BoatRules.seatPhrase)

/** Boat types by their code ("4-", "8+"): rowers in the boat, not counting a cox. */
export type BoatType = "1x" | "2x" | "2-" | "4-" | "4+" | "4x" | "4x+" | "8+";
const ROWERS: Record<BoatType, number> = { "1x": 1, "2x": 2, "2-": 2, "4-": 4, "4+": 4, "4x": 4, "4x+": 4, "8+": 8 };

/** "You’re at stroke in", "You’re in seat 2 in", "You’re coxing". */
export function seatPhrase(seat: number, type: BoatType): string {
  if (seat === 0) return "You’re coxing";
  const rowers = ROWERS[type];
  if (rowers === 1) return "You’re in";
  if (seat === rowers) return "You’re at stroke in";
  if (seat === 1) return "You’re at bow in";
  return `You’re in seat ${seat} in`;
}

/** A water session with the viewer's boat and seat in it, if they have one. */
export interface WaterRow {
  session: Pick<WaterSession, "id">;
  myBoat: { name: string; boatType: BoatType } | null;
  mySeat: number | null;
  /** Boats in it (0 when only the viewer's own are loaded). */
  boatCount: number;
}

/** "You’re at stroke in M1 four", "3 boats", "No boats yet". */
export function waterDetail(row: WaterRow): string {
  if (row.myBoat && row.mySeat !== null) return `${seatPhrase(row.mySeat, row.myBoat.boatType)} ${row.myBoat.name}`;
  if (row.boatCount === 0) return "No boats yet";
  return row.boatCount === 1 ? "1 boat" : `${row.boatCount} boats`;
}

/** Inside its practice: your seat, else "Boats planned". */
export function foldedDetail(row: WaterRow): string {
  return row.myBoat === null ? "Boats planned" : waterDetail(row);
}
