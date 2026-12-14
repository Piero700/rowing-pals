// Compare's rules (spec §2.12, web only): the squad table's Improved, attendance, volume and last set workout, the
// compare chart's four corners, and where an Improved came from. Pure: no DOM, no network. Days are the coach's LOCAL
// calendar days throughout.

import type { SessionInput } from "../../paceEngine";
import type { Prediction } from "../../paceEngine/prediction";
import { isShowable, isoDay } from "../predictions/predictionHistory";
import type { DailyTotal } from "../predictions/rosterData";
import { addDays } from "../rules/calendarRules";
import type { AttendanceMark, CoachWorkout, Practice, WorkoutAttendance } from "../rules/calendarTypes";
import { attendanceOver, roundHalfAway } from "../rules/coachingRules";
import { NEEDS } from "../tokens";

/** A period as whole LOCAL days: `from` is midnight at the start of the first day and `to` is midnight at the start of
 *  the LAST day, so both days are inside it ("4 weeks" to today is `to` = today's midnight, `from` = 27 days before). */
export type Period = { from: Date; to: Date };

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** A period from two days, however they were made (a time of day is dropped). */
export function periodOf(from: Date, to: Date): Period {
  return { from: startOfDay(from), to: startOfDay(to) };
}

/** The last `weeks` weeks to `today`, today included (the same window as Needs you's attendance). */
export function lastWeeks(weeks: number, today: Date): Period {
  return periodOf(addDays(startOfDay(today), 1 - weeks * 7), today);
}

/** True when the local day `d` falls in the period (both end days included). */
const inPeriod = (period: Period, dayText: string): boolean => dayText >= isoDay(period.from) && dayText <= isoDay(period.to);

// MARK: - Improved

/** A prediction's 2k split in seconds per 500 m (the 2k's time over its four 500s, as the crewing picker's 2k), or
 *  null when it isn't showable (Insufficient Data, a Population Estimate that's switched off, or no time). */
export function splitOf(prediction: Prediction | null): number | null {
  if (prediction === null || !isShowable(prediction)) return null;
  const total = prediction.predictedTotalTimeSeconds;
  // The split is the 2k's: a prediction for another target distance isn't comparable.
  if (prediction.targetDistanceM !== null && prediction.targetDistanceM !== undefined && prediction.targetDistanceM !== 2000) return null;
  return total === null || total === undefined || !(total > 0) ? null : total / 4;
}

/** True when the rower has an erg session on or before `lastDay` among the loaded sessions (Compare loads from 90 days
 *  before its period's start, so that is its window). Compare's "No erg posts" and Needs you's "No faster" both use this. */
export function hasErgPosts(sessions: readonly { user_id: string; session_date: string }[], userId: string, lastDay: string): boolean {
  return sessions.some((s) => s.user_id === userId && s.session_date <= lastDay);
}

/** Rounds to tenths, the way every split change is shown ("-0.8"). */
export const tenths = (x: number): number => roundHalfAway(x * 10) / 10;

/** The change in predicted 2k split from `start` to `end`, seconds per 500 m: negative is faster. Null unless BOTH
 *  predictions are showable, so a rower with nothing at either end never shows a made-up number. */
export function improved(start: Prediction | null, end: Prediction | null): number | null {
  const a = splitOf(start);
  const b = splitOf(end);
  return a === null || b === null ? null : tenths(b - a);
}

/** "faster" at NEEDS.fasterBy (-0.3) or better (green), "notFaster" above it (amber), "none" with no number. */
export function improvedTone(v: number | null): "faster" | "notFaster" | "none" {
  if (v === null) return "none";
  return tenths(v) <= NEEDS.fasterBy ? "faster" : "notFaster";
}

/** "−0.8 s", "+0.4 s", "0.0 s" (a real minus sign, one decimal). */
export function changeText(change: number): string {
  const n = tenths(change);
  const body = Math.abs(n).toFixed(1);
  return n < 0 ? `−${body} s` : n > 0 ? `+${body} s` : `${body} s`;
}

/** What the Improved cell says: "Cox" for a cox (a cox has no erg Improved), "No erg posts" when the rower has no erg
 *  history at all, a dash when they have posts but no change can be worked out, otherwise the change. Never blank. */
export function improvedCell(row: { isCox: boolean; hasErgPosts: boolean; improved: number | null }): string {
  if (row.isCox) return "Cox";
  if (!row.hasErgPosts) return "No erg posts";
  return row.improved === null ? "—" : changeText(row.improved);
}

// MARK: - Attendance, volume, last set workout

/** A rower's attendance on Compare: counted exactly as on their own page (`attendanceOver`: started, uncancelled
 *  practices and the set workouts, Late attended, Excused left out), over the chosen period instead of eight weeks.
 *  The share is attended / set. */
export function attendanceIn(
  period: Period,
  input: {
    workouts: readonly Pick<CoachWorkout, "id" | "workoutDate">[];
    audiences: ReadonlyMap<string, ReadonlySet<string>>;
    posted: ReadonlyMap<string, ReadonlySet<string>>;
    practices: readonly Pick<Practice, "id" | "startsAt" | "cancelled">[];
    marks: readonly AttendanceMark[];
  },
  userId: string,
  now: Date,
): WorkoutAttendance {
  const inside = input.practices.filter((p) => inPeriod(period, isoDay(p.startsAt)));
  // `today` is the real today (a workout counts as missed only once its day is over); the period's end only trims.
  const lastDay = isoDay(period.to);
  const workouts = input.workouts.filter((w) => w.workoutDate <= lastDay);
  const all = attendanceOver({ ...input, workouts, practices: inside, since: isoDay(period.from), today: isoDay(now), now });
  return all.get(userId) ?? { attended: 0, set: 0 };
}

/** One rower's erg metres on the days in the period, from `daily_totals`. */
export function volumeIn(period: Period, dailyTotals: readonly DailyTotal[], userId: string): number {
  let metres = 0;
  for (const t of dailyTotals) if (t.user_id === userId && inPeriod(period, t.day)) metres += t.distance_m;
  return metres;
}

/** A rower's result on one set workout: their average split and the target, both in ms per 500 m. */
export interface SetWorkoutResult {
  workoutId: string;
  title: string;
  /** "YYYY-MM-DD". */
  workoutDate: string;
  averageSplitMs: number | null;
  targetSplitMs: number | null;
}

/** The latest set workout in the period that has a result (ties on the day go to the later in the list); null with none. */
export function lastSetWorkout(period: Period, results: readonly SetWorkoutResult[]): SetWorkoutResult | null {
  let last: SetWorkoutResult | null = null;
  for (const r of results) {
    if (!inPeriod(period, r.workoutDate)) continue;
    if (last === null || r.workoutDate >= last.workoutDate) last = r;
  }
  return last;
}

// MARK: - Compare chart

export type Quadrant = "comingFaster" | "fasterMissing" | "comingNotFaster" | "push";

export const QUADRANT_NAMES: Record<Quadrant, string> = {
  comingFaster: "Coming and getting faster",
  fasterMissing: "Getting faster, missing practice",
  comingNotFaster: "Coming but not getting faster",
  push: "Push: missing and not faster",
};

/** Attendance (0 to 1) splits at NEEDS.attendanceBelow, the line Needs you's "coming less" uses (under it is missing);
 *  Improved splits at NEEDS.fasterBy, the line that makes it green (at it or below is faster). */
export function quadrant(attendance: number, improvedBy: number): Quadrant {
  const coming = attendance >= NEEDS.attendanceBelow;
  const faster = tenths(improvedBy) <= NEEDS.fasterBy; // the value as shown, so the dot and the cell agree
  if (coming) return faster ? "comingFaster" : "comingNotFaster";
  return faster ? "fasterMissing" : "push";
}

// MARK: - Improved, opened

/** The timed tests' lengths in minutes (4min, 30min, 60min: StandardTest's duration-based ones). */
const TIMED_MINUTES: readonly number[] = [4, 30, 60];
/** The standard distance tests' metres (500m, 1k, 2k, 5k, 6k, 10k). */
const STANDARD_DISTANCES: ReadonlySet<number> = new Set([500, 1000, 2000, 5000, 6000, 10000]);

/** The label of a continuous piece as the app names a test: "2k", "5k", "500m", or "30′" for a timed one; null for an
 *  interval piece, a volume-only piece or one with no split. */
function pieceLabel(s: SessionInput): { label: string; order: number; split: number } | null {
  if (s.volumeOnly) return null;
  if (s.repDistanceM !== null && s.repDistanceM < s.distanceM) return null;
  const split = s.splitS ?? (s.timeS !== null && s.distanceM > 0 ? (s.timeS / s.distanceM) * 500 : null);
  if (split === null || !(split > 0)) return null;
  // SessionInput carries no fixed-time flag, so a piece of exactly 4, 30 or 60 minutes counts as timed unless its
  // distance is a standard one: a 1k rowed in exactly 4:00 stays "1k".
  const minutes = s.timeS === null || STANDARD_DISTANCES.has(s.distanceM) ? undefined : TIMED_MINUTES.find((m) => Math.abs(s.timeS! - m * 60) < 1);
  if (minutes !== undefined) return { label: `${minutes}′`, order: 1_000_000 + minutes, split };
  if (!(s.distanceM > 0)) return null;
  const label = s.distanceM % 1000 === 0 ? `${s.distanceM / 1000}k` : `${s.distanceM}m`;
  return { label, order: s.distanceM, split };
}

/** Whole local days from `a` to `b`, immune to the clocks changing. */
const daysFrom = (a: Date, b: Date): number =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);

/**
 * Where an Improved came from: for each distance or time rowed in BOTH halves of the period, the best split early
 * against the best split late (late minus early, seconds per 500 m to tenths, negative is faster).
 *
 * "Early" is the first half of the period's days and "late" the second (the odd day of an odd-length period goes to
 * late), so every piece counts and a 4-week period compares its first two weeks with its last two. A distance or time
 * rowed in only one half is left out. Ordered by distance, then the timed tests.
 */
export function improvedBreakdown(history: readonly SessionInput[], period: Period): { label: string; change: number }[] {
  const length = daysFrom(period.from, period.to) + 1;
  const earlyDays = Math.floor(length / 2);
  const early = new Map<string, { order: number; best: number }>();
  const late = new Map<string, number>();
  for (const s of history) {
    const offset = daysFrom(period.from, s.date);
    if (offset < 0 || offset >= length) continue;
    const piece = pieceLabel(s);
    if (piece === null) continue;
    if (offset < earlyDays) {
      const have = early.get(piece.label);
      if (!have || piece.split < have.best) early.set(piece.label, { order: piece.order, best: piece.split });
    } else {
      const have = late.get(piece.label);
      if (have === undefined || piece.split < have) late.set(piece.label, piece.split);
    }
  }
  return [...early.entries()]
    .filter(([label]) => late.has(label))
    .sort((a, b) => a[1].order - b[1].order)
    .map(([label, e]) => ({ label, change: tenths(late.get(label)! - e.best) }));
}
