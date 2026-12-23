import { STANDARD_TESTS, type Test } from "@/log/tests";
import { dayDate, isoDay } from "@/lib/dates";
import { duration, grouped, metres } from "@/lib/format";

export type DayTotal = { day: string; distance_m: number; session_count: number };
export type Week = { start: Date; metres: number; isNow: boolean };
/** Twelve weeks, on every chart of the profile. */
export const WEEKS = 12;

const plusDays = (day: Date, count: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + count);
export const mondayOf = (day: Date): Date => plusDays(day, -((day.getDay() + 6) % 7));

/** Metres each Monday to Sunday, oldest first, ending with this week. */
export function weeklyMetres(totals: readonly DayTotal[], now: Date): Week[] {
  const thisWeek = mondayOf(now);
  const byWeek = new Map<string, number>();
  for (const total of totals) {
    const week = isoDay(mondayOf(dayDate(total.day)));
    byWeek.set(week, (byWeek.get(week) ?? 0) + total.distance_m);
  }
  return Array.from({ length: WEEKS }, (_, index) => {
    const start = plusDays(thisWeek, (index - WEEKS + 1) * 7);
    return { start, metres: byWeek.get(isoDay(start)) ?? 0, isNow: index === WEEKS - 1 };
  });
}

export type GridDay = { posted: boolean; isToday: boolean; isAhead: boolean };
/** Seven rows, Monday first, of twelve weeks. */
export function postedDays(totals: readonly DayTotal[], now: Date): GridDay[][] {
  const posted = new Set(totals.filter((total) => total.distance_m > 0).map((total) => total.day));
  const today = isoDay(now);
  const first = plusDays(mondayOf(now), (1 - WEEKS) * 7);
  return Array.from({ length: 7 }, (_, row) => Array.from({ length: WEEKS }, (_, column) => {
    const day = isoDay(plusDays(first, column * 7 + row));
    return { posted: posted.has(day), isToday: day === today, isAhead: day > today };
  }));
}
export const countPosted = (grid: readonly (readonly GridDay[])[]): number => grid.flat().filter((day) => day.posted).length;

/** The top of the volume chart: 1, 2, 2.5 or 5 times a power of ten, never under 1,000 m. */
export function axisTop(values: readonly number[]): number {
  const peak = Math.max(1000, ...values);
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  return (([1, 2, 2.5, 5, 10].find((step) => step * magnitude >= peak)) ?? 10) * magnitude;
}
/** "950", "12.4k". */
export const compact = (value: number): string => (value < 1000 ? String(value) : `${(value / 1000).toFixed(1)}k`);
export const compactAxis = (value: number): string => compact(value).replace(".0k", "k");

export const shortTitle = (test: Test): string => (test.durationMs === null ? test.label.toUpperCase() : `${test.durationMs / 60_000} MIN`);
export const longTitle = (test: Test): string => (test.durationMs === null ? `${grouped(test.distanceM ?? 0)} METRES` : `${test.durationMs / 60_000} MINUTES`);

export type TestResult = { distance_key: string; distance_m: number; time_ms: number };
const isBetter = (test: Test, a: TestResult, b: TestResult) => (test.durationMs === null ? a.time_ms < b.time_ms : a.distance_m > b.distance_m);
export const valueText = (test: Test, value: number): string => (test.durationMs === null ? duration(value) : metres(value));
export type BestTile = { test: Test; value: string | null };
export const bestTiles = (results: readonly TestResult[]): BestTile[] =>
  STANDARD_TESTS.map((test) => {
    const mine = results.filter((result) => result.distance_key === test.key);
    const best = mine.length ? mine.reduce((held, result) => (isBetter(test, result, held) ? result : held)) : null;
    return { test, value: best && valueText(test, test.durationMs === null ? best.time_ms : best.distance_m) };
  });

export type PbPoint = { id: string; at: Date; value: number };
/** Only the results that were a best when they were set, oldest first. */
export function personalBests(test: Test, results: readonly (TestResult & { id: string; set_at: string })[]): PbPoint[] {
  const points: PbPoint[] = [];
  let held: TestResult | null = null;
  for (const result of [...results].sort((a, b) => a.set_at.localeCompare(b.set_at))) {
    if (held && !isBetter(test, result, held)) continue;
    held = result;
    points.push({ id: result.id, at: new Date(result.set_at), value: test.durationMs === null ? result.time_ms : result.distance_m });
  }
  return points;
}
/** How much better the latest is than the first; null with only one. */
export const gain = (points: readonly PbPoint[]): number | null => (points.length < 2 ? null : Math.abs(points[points.length - 1].value - points[0].value));

/** 1 for the best. Null for someone with nothing to rank. */
export function rankOf(id: string, values: ReadonlyMap<string, number>, higherIsBetter: boolean): number | null {
  const own = values.get(id);
  return own === undefined ? null : [...values.values()].filter((value) => (higherIsBetter ? value > own : value < own)).length + 1;
}
