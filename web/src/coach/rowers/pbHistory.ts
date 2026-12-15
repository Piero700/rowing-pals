// PBHistoryViewModel and PBHistoryView's arithmetic: one rower's results at one test, each flagged for whether it was a
// personal best when it was set, in the chosen period, with the chart's scale.

import { metresText } from "../../lib/format";
import { durationMsText } from "../rules/coachingRules";
import { dayMonth } from "./dayMonth";
import type { TestEntry } from "./testLines";

/** One result: its day, and its value (milliseconds for a distance test, metres for a timed test). */
export interface PBPoint {
  id: string;
  date: Date;
  value: number;
  isPB: boolean;
  /** Typed in, not photographed. */
  entered: boolean;
}

export type Period = "threeMonths" | "sixMonths" | "all";
export const PERIODS: readonly { id: Period; label: string; months: number | null }[] = [
  { id: "threeMonths", label: "3 months", months: 3 },
  { id: "sixMonths", label: "6 months", months: 6 },
  { id: "all", label: "All time", months: null },
];

export interface ResultRow {
  id: string;
  distance_m: number;
  time_ms: number;
  set_at: string;
  /** Typed in, not photographed. */
  entered?: boolean;
}

/** Every result, oldest first, flagged for whether it beat everything before it. Whether a result was a PB is a
 *  historical fact, worked out over the whole history and never again per period. */
export function allPoints(rows: readonly ResultRow[], test: Pick<TestEntry, "isDurationBased">): PBPoint[] {
  let best: number | null = null;
  return [...rows]
    .sort((a, b) => new Date(a.set_at).getTime() - new Date(b.set_at).getTime())
    .map((row) => {
      const value = test.isDurationBased ? row.distance_m : row.time_ms;
      // The first result ever is trivially a PB.
      const isPB = best === null || (test.isDurationBased ? value > best : value < best);
      if (isPB) best = value;
      return { id: row.id, date: new Date(row.set_at), value, isPB, entered: row.entered === true };
    });
}

/** The results in the period (months back from `now`): the list's. */
export function inPeriod(points: readonly PBPoint[], period: Period, now: Date): PBPoint[] {
  const months = PERIODS.find((p) => p.id === period)?.months ?? null;
  if (months === null) return [...points];
  const cutoff = new Date(now.getFullYear(), now.getMonth() - months, now.getDate(), now.getHours(), now.getMinutes());
  return points.filter((p) => p.date >= cutoff);
}

/** The chart's points: only those that were a PB when set. */
export const pbPoints = (points: readonly PBPoint[], period: Period, now: Date): PBPoint[] => inPeriod(points.filter((p) => p.isPB), period, now);

/** The last PB ever, whatever the period. */
export const currentPB = (points: readonly PBPoint[]): PBPoint | null => [...points].reverse().find((p) => p.isPB) ?? null;

/** The current PB against the first one ever: null with only one. */
export function gainSinceFirstPB(points: readonly PBPoint[]): number | null {
  const pbs = points.filter((p) => p.isPB);
  if (pbs.length < 2) return null;
  return Math.abs(pbs[pbs.length - 1].value - pbs[0].value);
}

export { metresText };

/** A timed test's value is the distance covered; a distance test's is the time taken. */
export const valueText = (value: number, isDurationBased: boolean): string =>
  isDurationBased ? metresText(value) : durationMsText(Math.trunc(value));

/** "14 Sep 2026". */
export const fullDay = (d: Date): string => `${dayMonth(d)} ${d.getFullYear()}`;

/** "Sep 26": the month and two-digit year on the chart's ends. */
export function monthYear(d: Date): string {
  return `${dayMonth(d).split(" ")[1]} ${String(d.getFullYear() % 100).padStart(2, "0")}`;
}

/** How v3 names a test on screen: "2K", "500M", "30 MIN" (StandardTest.shortTitle). A club's timed test is read from
 *  its label ("20min", "30s"); a standard one from its key. */
export function shortTitle(test: TestEntry): string {
  const label = test.label;
  const minutes = /^(\d+)min$/.exec(label);
  if (minutes) return `${minutes[1]} MIN`;
  const seconds = /^(\d+)s$/.exec(label);
  if (seconds) return `${seconds[1]} SEC`;
  return label.toUpperCase();
}

/** The chart's value scale, bigger values higher up: a faster 2k sits lower ("Lower is faster"), a longer 30 minute
 *  piece higher. Padded generously under a time chart's best and a little above its slowest. */
export function yDomain(values: readonly number[], isDurationBased: boolean): [number, number] {
  if (values.length === 0) return [0, 1];
  const low = Math.min(...values), high = Math.max(...values);
  const range = high - low;
  if (isDurationBased) return [Math.max(0, low - Math.max(range * 0.25, 200)), high + Math.max(range * 0.5, 400)];
  return [Math.max(0, low - 120_000), high + Math.max(range * 0.25, 5_000)];
}

/** Five grid values from the top down. */
export function gridValues([low, high]: [number, number]): number[] {
  return [0, 1, 2, 3, 4].map((i) => high - ((high - low) * i) / 4);
}
