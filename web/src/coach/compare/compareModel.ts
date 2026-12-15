// What the Rowers page shows for a period (decision 130): each rower's numbers and the lines of their predicted 2k,
// worked out from what the page read. Pure: no DOM, no network. The rules themselves (2k trend, attendance, volume) are
// in compareRules.

import type { SessionInput } from "../../paceEngine";
import type { Prediction } from "../../paceEngine/prediction";
import type { SquadPredictions } from "../predictions/computePredictions";
import { historyDays, historyFrom, isShowable, isoDay } from "../predictions/predictionHistory";
import type { RosterData, TestRow } from "../predictions/rosterData";
import { addDays, parseDay, term } from "../rules/calendarRules";
import type { ClubMember, ClubTerm, RowingSide, WorkoutAttendance } from "../rules/calendarTypes";
import { daysBetween, durationMsText, predictedTime, predictionRange } from "../rules/coachingRules";
import { rowerGroupOf, type RowerGroup } from "../rules/rowerGroup";
import { dayMonth } from "../rowers/dayMonth";
import type { AttendanceReads } from "../rowers/rowersService";
import { firstName } from "../rules/names";
import { periodText } from "../shared/display";
import { LINE_WEEKS, NEEDS, PREDICTION_STEP_DAYS } from "../tokens";
import { attendanceIn, hasErgPosts as hasErgPostsIn, improved, lastWeeks, periodOf, volumeIn, type Period } from "./compareRules";
import { startOfDay } from "../rules/dates";

// MARK: - Period

export type PeriodChoice = "weeks" | "term" | "dates";

/** The period buttons, in the board's order. */
export const PERIOD_CHOICES: readonly { id: PeriodChoice; label: string }[] = [
  { id: "weeks", label: `${NEEDS.weeks} weeks` },
  { id: "term", label: "This term" },
  { id: "dates", label: "Your dates" },
];

/** This term up to today: the term holding today, else the last one that has started; null with none. */
export function termPeriod(terms: readonly ClubTerm[], today: Date): Period | null {
  const day = isoDay(today);
  const current = term(day, [...terms]) ?? [...terms].filter((t) => t.startsOn <= day).sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1))[0] ?? null;
  if (!current) return null;
  const from = parseDay(current.startsOn);
  const to = parseDay(current.endsOn);
  if (!from || !to) return null;
  return periodOf(from, to < startOfDay(today) ? to : today);
}

/** The four weeks to today. */
export const weeksPeriod = (today: Date): Period => lastWeeks(NEEDS.weeks, today);

/** How far back Your dates can start. A year half typed (0002, 0202) is a date too, and would ask for centuries. */
const EARLIEST_YEARS = 3;
export const earliestDay = (today: Date): Date => new Date(today.getFullYear() - EARLIEST_YEARS, today.getMonth(), today.getDate());

/** Your dates as a period, or why not. A last day after today is counted to today (and the page says so); a first day
 *  after today, or after the last, is no period. */
export function datesPeriod(from: string, to: string, today: Date): { period: Period | null; problem: string | null; clamped: boolean } {
  const a = parseDay(from);
  const b = parseDay(to);
  if (!a || !b) return { period: null, problem: "Choose a first and a last day.", clamped: false };
  if (a < earliestDay(today)) return { period: null, problem: `Choose a first day in the last ${EARLIEST_YEARS} years.`, clamped: false };
  if (a > today) return { period: null, problem: "The first day can’t be after today.", clamped: false };
  if (a > b) return { period: null, problem: "Choose a first day on or before the last.", clamped: false };
  return { period: periodOf(a, b > today ? today : b), problem: null, clamped: b > today };
}

/** A period as a column heading says it: "4 wks", "this term", or its dates (also when the last term has ended). */
export function periodName(choice: PeriodChoice, period: Period, today: Date): string {
  if (choice === "weeks") return `${NEEDS.weeks} wks`;
  if (choice === "term" && isoDay(period.to) === isoDay(today)) return "this term";
  return isoDay(period.from) === isoDay(period.to) ? dayMonth(period.from) : periodText(period.from, period.to);
}

/** A day a week back from `to`, oldest first. The line always starts on the period's first day, so a test on it shows:
 *  a first day less than three days before the next point takes that point's place, so the two never sit on each other. */
export function weeklyDays(from: Date, to: Date): Date[] {
  const days: Date[] = [to];
  for (let d = addDays(to, -PREDICTION_STEP_DAYS); d >= from; d = addDays(d, -PREDICTION_STEP_DAYS)) days.unshift(d);
  const gap = daysBetween(from, days[0]);
  if (gap > 0 && gap < 3 && days.length > 1) days[0] = from;
  else if (gap > 0) days.unshift(from);
  return days;
}

/** The table's 8-week line: a day a week to today, whatever the period. */
export const lineDays = (today: Date): Date[] => weeklyDays(addDays(startOfDay(today), -LINE_WEEKS * 7), startOfDay(today));

/** Every day the page needs a prediction for, oldest first: the chart's, the 8-week line's, and the period's two ends
 *  for the trend. The first is the earliest (`loadRosterData`'s `asOf`). */
export function predictionDays(period: Period, today: Date): Date[] {
  const all = [period.from, ...weeklyDays(period.from, period.to), ...lineDays(today)];
  return [...new Map(all.map((d) => [isoDay(d), d])).values()].sort((a, b) => a.getTime() - b.getTime());
}

// MARK: - Rows

export interface LinePoint {
  day: Date;
  seconds: number;
}

/** One rower's row. A null number is a cell with no number in it (sorted last). */
export interface CompareRow {
  id: string;
  name: string;
  firstName: string;
  group: RowerGroup;
  squadIds: string[];
  side: RowingSide | null;
  isCox: boolean;
  hasErgPosts: boolean;
  /** Their 2k today, in ms: the prediction, or their latest test when there is none to show. */
  twoKMs: number | null;
  twoKText: string | null;
  /** "±4s"; null for a test. */
  twoKRange: string | null;
  twoKIsTest: boolean;
  /** Their predicted 2k a week at a time over the last 8 weeks. */
  line: LinePoint[];
  improved: number | null;
  attendance: WorkoutAttendance;
  volumeM: number;
  /** Their pieces, for where the trend came from. */
  history: SessionInput[];
}

/** A rower's prediction on a day, or null. */
export const predictionOn = (predictions: SquadPredictions, id: string, day: Date): Prediction | null =>
  predictions.get(id)?.get(isoDay(day)) ?? null;

/** Their predicted 2k on each of `days` (a day without a prediction to show is left out). */
export function pointsOf(predictions: SquadPredictions, id: string, days: readonly Date[]): LinePoint[] {
  return days.flatMap((day) => {
    const p = predictionOn(predictions, id, day);
    const s = p !== null && isShowable(p) ? p.predictedTotalTimeSeconds : null;
    return typeof s === "number" && s > 0 ? [{ day, seconds: s }] : [];
  });
}

/** "2026-09-01" for a test's `set_at`, as the coach's LOCAL day (a bare day is taken as it is). */
export function localDayOf(text: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? text.slice(0, 10) : isoDay(d);
}

export interface RowsInput {
  data: RosterData;
  members: readonly ClubMember[];
  reads: AttendanceReads;
  predictions: SquadPredictions;
  period: Period;
  now: Date;
}

/** Every rowing member's row, in roster order. */
export function compareRows({ data, members, reads, predictions, period, now }: RowsInput): CompareRow[] {
  const today = startOfDay(now);
  const side = new Map(members.map((m) => [m.id, m.side]));
  // As far back as Needs doing looks, so both say "No erg posts" about the same rowers however much the line has read.
  const since = isoDay(addDays(period.from, -historyDays));
  const recent = data.sessions.filter((s) => s.session_date >= since);
  return data.profiles.map((p) => {
    const isCox = side.get(p.id) === "cox";
    const hasErgPosts = hasErgPostsIn(recent, p.id, isoDay(today));
    const end = predictionOn(predictions, p.id, today);
    const showable = !isCox && end !== null && isShowable(end) && typeof end.predictedTotalTimeSeconds === "number" ? end : null;
    const test = isCox || showable ? null : data.twoKs.filter((t) => t.user_id === p.id).sort((a, b) => (a.set_at < b.set_at ? 1 : -1))[0] ?? null;
    return {
      id: p.id,
      name: p.display_name,
      firstName: firstName(p.display_name),
      group: rowerGroupOf(p),
      squadIds: data.squads.filter((s) => s.memberIds.includes(p.id)).map((s) => s.id),
      side: side.get(p.id) ?? null,
      isCox,
      hasErgPosts,
      twoKMs: showable ? Math.round(showable.predictedTotalTimeSeconds as number) * 1000 : test?.time_ms ?? null,
      twoKText: showable ? predictedTime(showable) : test ? durationMsText(test.time_ms) : null,
      twoKRange: showable ? predictionRange(showable) : null,
      twoKIsTest: test !== null,
      line: isCox ? [] : pointsOf(predictions, p.id, lineDays(now)),
      improved: isCox ? null : improved(predictionOn(predictions, p.id, period.from), predictionOn(predictions, p.id, period.to)),
      attendance: attendanceIn(period, reads, p.id, now),
      volumeM: volumeIn(period, data.totals, p.id),
      history: historyFrom(
        data.sessions.filter((s) => s.user_id === p.id),
        data.declaredBests.filter((b) => b.user_id === p.id),
      ),
    };
  });
}

// MARK: - Over time

/** A 2k test read from a monitor photo, on its own day. */
export interface TestPoint {
  day: Date;
  seconds: number;
}

export interface OverTimeLine {
  id: string;
  name: string;
  firstName: string;
  /** Which of the chart's colours is theirs: it stays theirs as others are ticked and unticked. */
  slot: number;
  points: LinePoint[];
  tests: TestPoint[];
}

/** A rower's line: their predicted 2k on each day, and the tests they set between the first and the last. */
export function overTime(row: Pick<CompareRow, "id" | "name" | "firstName">, slot: number, predictions: SquadPredictions, days: readonly Date[], twoKs: readonly TestRow[]): OverTimeLine {
  const first = isoDay(days[0]);
  const last = isoDay(days[days.length - 1]);
  const tests = twoKs.filter((t) => t.user_id === row.id).flatMap((t) => {
    const text = localDayOf(t.set_at);
    const day = text >= first && text <= last ? parseDay(text) : null;
    return day ? [{ day, seconds: t.time_ms / 1000 }] : [];
  }).sort((a, b) => a.day.getTime() - b.day.getTime());
  return { id: row.id, name: row.name, firstName: row.firstName, slot, points: pointsOf(predictions, row.id, days), tests };
}

/** The lowest colour nobody in `used` has. */
export function freeSlot(used: Iterable<number>): number {
  const taken = new Set(used);
  let slot = 0;
  while (taken.has(slot)) slot += 1;
  return slot;
}
