// Compare's page model (spec §2.12, web only): the squad table's rows, their order, the chart's measures, Over time's
// lines and Pieces' tables, worked out from what the page read. Pure: no DOM, no network. The rules themselves (Improved,
// attendance, volume, the chart's corners) are in compareRules.

import type { SessionInput } from "../../paceEngine";
import type { Prediction } from "../../paceEngine/prediction";
import type { SquadPredictions } from "../predictions/computePredictions";
import { historyFrom, isShowable, isoDay } from "../predictions/predictionHistory";
import type { RosterData } from "../predictions/rosterData";
import { addDays, dayLabel, parseDay, term } from "../rules/calendarRules";
import type { ClubMember, ClubTerm, WorkoutAttendance } from "../rules/calendarTypes";
import { attendancePercent, durationMsText, predictedTime, roundHalfAway } from "../rules/coachingRules";
import { rowerGroupOf, type RowerGroup } from "../rules/rowerGroup";
import { rowedReps, valueText, type LinkedSegment } from "../rules/workoutRules";
import type { AttendanceReads, SetWorkout } from "../rowers/rowersService";
import { NEEDS } from "../tokens";
import {
  attendanceIn, improved, improvedCell, lastSetWorkout, lastWeeks, periodOf, volumeIn, type Period, type SetWorkoutResult,
} from "./compareRules";

// MARK: - Period

export type PeriodChoice = "weeks" | "term" | "dates";

/** The period buttons, in the board's order. */
export const PERIOD_CHOICES: readonly { id: PeriodChoice; label: string }[] = [
  { id: "weeks", label: `${NEEDS.weeks} weeks` },
  { id: "term", label: "This term" },
  { id: "dates", label: "Your dates" },
];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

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

/** The days a prediction is worked out for: the period's first day, a week on each time, and its last day. The first is
 *  the earliest (`loadRosterData`'s `asOf`). */
export function predictionDays(period: Period): Date[] {
  const days: Date[] = [];
  const last = isoDay(period.to);
  for (let d = period.from; isoDay(d) < last; d = addDays(d, 7)) days.push(d);
  days.push(period.to);
  return days;
}

// MARK: - Rows

/** One rower's row of the squad table. A null number is a cell with no number in it (sorted last). */
export interface CompareRow {
  id: string;
  name: string;
  firstName: string;
  group: RowerGroup;
  squadIds: string[];
  isCox: boolean;
  hasErgPosts: boolean;
  /** Their 2k in seconds: a test newer than anything the prediction learnt from, else the prediction. */
  twoKSeconds: number | null;
  twoKText: string;
  /** True when the 2k is a test result, not a prediction. */
  twoKIsTest: boolean;
  /** No erg posts and no test: the cell offers a test score. */
  offersTestScore: boolean;
  improved: number | null;
  improvedText: string;
  attendance: WorkoutAttendance;
  attendancePercent: number | null;
  volumeM: number;
  setWorkoutMs: number | null;
  /** Their pieces for Improved's breakdown. */
  history: SessionInput[];
}

/** What a cell reads while its prediction is still being worked out. */
export const PENDING = "…";

/** A rower's prediction on a day, or null. */
export const predictionOn = (predictions: SquadPredictions, id: string, day: Date): Prediction | null =>
  predictions.get(id)?.get(isoDay(day)) ?? null;

/** A rower's average split on a set workout, ms per 500 m: the mean of the reps they rowed; for a workout without
 *  pieces, their main pieces' time over their distance. Null when they rowed none of it. */
export function workoutAverageMs(workout: Pick<SetWorkout, "pieces">, segments: readonly LinkedSegment[]): number | null {
  if (workout.pieces.length > 0) {
    const splits = rowedReps(workout.pieces, segments).flatMap((r) => (r === null ? [] : [r.splitMs]));
    return splits.length === 0 ? null : roundHalfAway(splits.reduce((a, b) => a + b, 0) / splits.length);
  }
  const main = segments.filter((s) => s.label !== "warmup" && s.label !== "cooldown" && s.distanceM > 0);
  const metres = main.reduce((n, s) => n + s.distanceM, 0);
  const ms = main.reduce((n, s) => n + s.timeMs, 0);
  return metres > 0 ? roundHalfAway((ms / metres) * 500) : null;
}

/** Each rower's segments on each workout. */
function segmentsBy(reads: AttendanceReads): Map<string, LinkedSegment[]> {
  const by = new Map<string, LinkedSegment[]>();
  for (const l of reads.linked) {
    const key = `${l.workoutId}/${l.userId}`;
    by.set(key, [...(by.get(key) ?? []), ...l.segments]);
  }
  return by;
}

/** The set workout the table's last column shows: the latest in the period with anyone's result; null with none. */
export function shownSetWorkout(reads: AttendanceReads, period: Period): SetWorkout | null {
  const segments = segmentsBy(reads);
  const results: SetWorkoutResult[] = [];
  for (const w of reads.workouts) {
    for (const l of reads.linked.filter((x) => x.workoutId === w.id)) {
      const avg = workoutAverageMs(w, segments.get(`${w.id}/${l.userId}`) ?? []);
      if (avg !== null) results.push({ workoutId: w.id, title: w.title, workoutDate: w.workoutDate, averageSplitMs: avg, targetSplitMs: null });
    }
  }
  const last = lastSetWorkout(period, results);
  return last === null ? null : reads.workouts.find((w) => w.id === last.workoutId) ?? null;
}

/** "3 × 2k · TUE": the set workout column's heading. */
export function setWorkoutHeading(workout: SetWorkout | null): string {
  if (workout === null) return "Set workout";
  const day = parseDay(workout.workoutDate);
  return day ? `${workout.title} · ${dayLabel(day).split(" ")[0]}` : workout.title;
}

export interface RowsInput {
  data: RosterData;
  members: readonly ClubMember[];
  reads: AttendanceReads;
  predictions: SquadPredictions;
  /** False while the predictions are still being worked out: their cells read "…". */
  settled: boolean;
  period: Period;
  now: Date;
}

/** Every rowing member's row, in roster order. */
export function compareRows({ data, members, reads, predictions, settled, period, now }: RowsInput): CompareRow[] {
  const lastDay = isoDay(period.to);
  const side = new Map(members.map((m) => [m.id, m.side]));
  const workout = shownSetWorkout(reads, period);
  const segments = segmentsBy(reads);
  return data.profiles.map((p) => {
    const isCox = side.get(p.id) === "cox";
    const sessions = data.sessions.filter((s) => s.user_id === p.id && s.session_date <= lastDay);
    const hasErgPosts = sessions.length > 0;
    const lastPost = sessions.reduce<string | null>((d, s) => (d === null || s.session_date > d ? s.session_date : d), null);
    const tests = data.twoKs.filter((t) => t.user_id === p.id && t.set_at.slice(0, 10) <= lastDay)
      .sort((a, b) => (a.set_at < b.set_at ? 1 : -1));
    const test = tests[0] ?? null;
    const end = predictionOn(predictions, p.id, period.to);
    const showable = end !== null && isShowable(end) && typeof end.predictedTotalTimeSeconds === "number";
    const testIsNewer = test !== null && (lastPost === null || test.set_at.slice(0, 10) >= lastPost);

    let twoKSeconds: number | null = null;
    let twoKText: string;
    let twoKIsTest = false;
    if (isCox) twoKText = "Cox";
    else if (test !== null && (testIsNewer || (settled && !showable) || !hasErgPosts)) {
      twoKSeconds = test.time_ms / 1000;
      twoKText = durationMsText(test.time_ms);
      twoKIsTest = true;
    } else if (!hasErgPosts) twoKText = "No erg posts";
    else if (!settled) twoKText = PENDING;
    else if (showable) {
      twoKSeconds = end.predictedTotalTimeSeconds as number;
      twoKText = predictedTime(end) ?? "—";
    } else twoKText = "—";

    const change = settled ? improved(predictionOn(predictions, p.id, period.from), end) : null;
    const improvedText = !isCox && hasErgPosts && !settled ? PENDING : improvedCell({ isCox, hasErgPosts, improved: change });
    const attendance = attendanceIn(period, reads, p.id, now);
    const mine = workout === null ? [] : segments.get(`${workout.id}/${p.id}`) ?? [];
    return {
      id: p.id,
      name: p.display_name,
      firstName: p.display_name.trim().split(/\s+/)[0] ?? "",
      group: rowerGroupOf(p),
      squadIds: data.squads.filter((s) => s.memberIds.includes(p.id)).map((s) => s.id),
      isCox,
      hasErgPosts,
      twoKSeconds,
      twoKText,
      twoKIsTest,
      offersTestScore: !isCox && !hasErgPosts && test === null,
      improved: isCox ? null : change,
      improvedText,
      attendance,
      attendancePercent: attendancePercent(attendance),
      volumeM: volumeIn(period, data.totals, p.id),
      setWorkoutMs: workout === null ? null : workoutAverageMs(workout, mine),
      history: historyFrom(
        data.sessions.filter((s) => s.user_id === p.id),
        data.declaredBests.filter((b) => b.user_id === p.id),
      ),
    };
  });
}

// MARK: - Sorting

export type SortKey = "name" | "twoK" | "improved" | "attendance" | "volume" | "setWorkout";

export const SORT_COLUMNS: readonly { key: SortKey; label: string }[] = [
  { key: "name", label: "Rower" },
  { key: "twoK", label: "2k" },
  { key: "improved", label: "Improved" },
  { key: "attendance", label: "Attendance" },
  { key: "volume", label: "Volume" },
  { key: "setWorkout", label: "Set workout" },
];

const sortValue = (row: CompareRow, key: SortKey): number | null => {
  switch (key) {
    case "twoK": return row.twoKSeconds;
    case "improved": return row.improved;
    case "attendance": return row.attendancePercent;
    case "volume": return row.hasErgPosts || row.volumeM > 0 ? row.volumeM : null;
    case "setWorkout": return row.setWorkoutMs;
    default: return null;
  }
};

const byName = (a: CompareRow, b: CompareRow) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" });

/** The rows in `key`'s order (ascending when `ascending`), rows with no number in that column always last and ties in
 *  name order, so nothing jumps about while predictions are still "…". */
export function sortRows(rows: readonly CompareRow[], key: SortKey, ascending: boolean): CompareRow[] {
  const sign = ascending ? 1 : -1;
  if (key === "name") return [...rows].sort((a, b) => sign * byName(a, b));
  return [...rows].sort((a, b) => {
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    if (va === null && vb === null) return byName(a, b);
    if (va === null) return 1;
    if (vb === null) return -1;
    return va === vb ? byName(a, b) : sign * (va - vb);
  });
}

// MARK: - Compare chart

export type Measure = "attendance" | "improved" | "volume" | "twoK";

export const MEASURES: Record<Measure, { label: string; axis: string }> = {
  attendance: { label: "Attendance", axis: "Attendance (%)" },
  improved: { label: "Getting faster", axis: "Getting faster (s/500m)" },
  volume: { label: "Erg volume", axis: "Erg volume (km)" },
  twoK: { label: "2k speed", axis: "2k speed" },
};

/** The chart's choices, as on the board: across, then up. */
export const ACROSS: readonly Measure[] = ["attendance", "volume", "twoK"];
export const UP: readonly Measure[] = ["improved", "twoK", "volume"];

/** A row's value on a measure, higher always better (further right, further up); null when it has none. */
export function measureValue(row: CompareRow, m: Measure): number | null {
  switch (m) {
    case "attendance": return row.attendancePercent;
    case "improved": return row.improved === null ? null : -row.improved;
    case "volume": return row.volumeM / 1000;
    case "twoK": return row.twoKSeconds === null ? null : -row.twoKSeconds;
  }
}

/** The value as the rower's row reads it: "80%", "−0.8 s", "12.4 km", "7:05". */
export function measureText(row: CompareRow, m: Measure): string {
  switch (m) {
    case "attendance": return row.attendancePercent === null ? "—" : `${row.attendancePercent}%`;
    case "improved": return row.improvedText;
    case "volume": return `${(row.volumeM / 1000).toFixed(1)} km`;
    case "twoK": return row.twoKText;
  }
}

/** The span an axis runs over: attendance always 0 to 100; the others the values with a margin, Getting faster
 *  always including no change and the green line. */
export function domain(m: Measure, values: readonly number[]): [number, number] {
  if (m === "attendance") return [0, 100];
  const all = m === "improved" ? [...values, 0, -NEEDS.fasterBy] : m === "volume" ? [...values, 0] : [...values];
  if (all.length === 0) return [0, 1];
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08;
  return [m === "volume" ? Math.max(0, lo - pad) : lo - pad, hi + pad];
}

/** Rowers on the chart: those with erg posts (a cox or a rower without an iPhone isn't on it) and a value on both axes. */
export const charted = (rows: readonly CompareRow[], x: Measure, y: Measure): CompareRow[] =>
  rows.filter((r) => !r.isCox && r.hasErgPosts && measureValue(r, x) !== null && measureValue(r, y) !== null);

// MARK: - Over time

export interface OverTimeLine {
  id: string;
  name: string;
  firstName: string;
  group: RowerGroup;
  points: { day: Date; seconds: number }[];
}

/** The ticked rowers' predicted 2k on each prediction day, one line each (days without a showable prediction left out). */
export function overTime(rows: readonly CompareRow[], predictions: SquadPredictions, days: readonly Date[]): OverTimeLine[] {
  return rows.map((r) => ({
    id: r.id, name: r.name, firstName: r.firstName, group: r.group,
    points: days.flatMap((day) => {
      const p = predictionOn(predictions, r.id, day);
      const s = p !== null && isShowable(p) ? p.predictedTotalTimeSeconds : null;
      return typeof s === "number" && s > 0 ? [{ day, seconds: s }] : [];
    }),
  }));
}

// MARK: - Pieces

export interface PiecesTable {
  workout: SetWorkout;
  /** One heading per rep ("2,000m"), or "Average" for a workout without pieces. */
  columns: string[];
  rows: { id: string; name: string; posted: boolean; cells: (number | null)[] }[];
}

/** The ticked rowers on each set workout in the period that any of them posted for, newest first, rep by rep. */
export function piecesTables(reads: AttendanceReads, period: Period, ticked: readonly CompareRow[]): PiecesTable[] {
  const segments = segmentsBy(reads);
  const ids = new Set(ticked.map((r) => r.id));
  const from = isoDay(period.from);
  const to = isoDay(period.to);
  return reads.workouts
    .filter((w) => w.workoutDate >= from && w.workoutDate <= to && reads.linked.some((l) => l.workoutId === w.id && ids.has(l.userId)))
    .sort((a, b) => (a.workoutDate === b.workoutDate ? 0 : a.workoutDate < b.workoutDate ? 1 : -1))
    .map((workout) => {
      const reps = workout.pieces.flatMap((p) => Array.from({ length: Math.max(1, p.reps) }, () => valueText(p)));
      return {
        workout,
        columns: reps.length > 0 ? reps : ["Average"],
        rows: ticked.map((r) => {
          const posted = reads.posted.get(workout.id)?.has(r.id) ?? false;
          const mine = segments.get(`${workout.id}/${r.id}`) ?? [];
          const cells = workout.pieces.length > 0
            ? rowedReps(workout.pieces, mine).map((rep) => rep?.splitMs ?? null)
            : [workoutAverageMs(workout, mine)];
          return { id: r.id, name: r.name, posted, cells };
        }),
      };
    });
}
