// A rower's tests (CoachingService.testLines, StandardTest, ClubTest.asTest and the page's testDetail): their latest
// result at each test, whether it's their best, and the words under it.

import { metresText } from "../../lib/format";
import { durationMsText, watts } from "../rules/coachingRules";
import { dayMonth } from "./dayMonth";
import type { ClubTestRow, RowerTestRow } from "./rowersService";

/** A test a result can belong to: the nine standard ones and the club's own. */
export interface TestEntry {
  key: string;
  label: string;
  /** 4min, 30min, 60min and the club's timed tests: fixed time, so a longer distance is better. */
  isDurationBased: boolean;
}

/** The nine standard tests, in the catalogue's order (StandardTest.all). Keys match `test_results.distance_key`. */
export const STANDARD_TESTS: readonly TestEntry[] = [
  { key: "500m", label: "500m", isDurationBased: false },
  { key: "1k", label: "1k", isDurationBased: false },
  { key: "2k", label: "2k", isDurationBased: false },
  { key: "5k", label: "5k", isDurationBased: false },
  { key: "6k", label: "6k", isDurationBased: false },
  { key: "10k", label: "10k", isDurationBased: false },
  { key: "4min", label: "4min", isDurationBased: true },
  { key: "30min", label: "30min", isDurationBased: true },
  { key: "60min", label: "60min", isDurationBased: true },
];

/** Standard tests then the club's, each club test keyed `club:<id>` in lower case (ClubTest.key). */
export function catalogue(club: readonly ClubTestRow[]): TestEntry[] {
  return [
    ...STANDARD_TESTS,
    ...club.map((t) => ({ key: `club:${t.id.toLowerCase()}`, label: t.label, isDurationBased: t.durationMs !== null })),
  ];
}

/** One test on a rower's page: their latest result, and whether it's their best. */
export interface TestLine {
  key: string;
  label: string;
  setAt: Date;
  distanceM: number;
  timeMs: number;
  splitMs: number;
  isDurationBased: boolean;
  isBest: boolean;
  /** The latest was typed in, not photographed. */
  entered: boolean;
}

/** The latest result per test, in the catalogue's order, marked when it's also the best. */
export function testLines(rows: readonly RowerTestRow[], tests: readonly TestEntry[]): TestLine[] {
  const lines: TestLine[] = [];
  for (const test of tests) {
    const results = rows.filter((r) => r.distance_key === test.key);
    if (results.length === 0) continue;
    const when = (r: RowerTestRow) => new Date(r.set_at).getTime();
    // On the same moment the later row wins: typed-in times come oldest first.
    const latest = results.reduce((a, b) => (when(b) >= when(a) ? b : a));
    const best = results.reduce((a, b) =>
      (test.isDurationBased ? b.distance_m > a.distance_m : b.time_ms < a.time_ms) ? b : a);
    lines.push({
      key: test.key,
      label: test.label,
      setAt: new Date(latest.set_at),
      distanceM: latest.distance_m,
      timeMs: latest.time_ms,
      splitMs: latest.split_ms,
      isDurationBased: test.isDurationBased,
      isBest: test.isDurationBased ? best.distance_m === latest.distance_m : best.time_ms === latest.time_ms,
      entered: latest.entered === true,
    });
  }
  return lines;
}

/** "14 Sep · 434 W · 5.86 W/kg": the day, the power at their average split and, with a bodyweight from the database,
 *  watts per kilogram. A junior's hidden weight (null) leaves the W/kg out, never divides by it. */
export function testDetail(line: TestLine, weightKg: number | null): string {
  const parts = [dayMonth(line.setAt)];
  const power = watts(line.splitMs);
  if (power !== null) {
    parts.push(`${Math.round(power)} W`);
    if (weightKg !== null && weightKg > 0) parts.push(`${(power / weightKg).toFixed(2)} W/kg`);
  }
  if (line.entered) parts.push("Entered");
  return parts.join(" · ");
}

/** The big figure on the right: the time for a distance test, the distance for a timed one ("7,420 m"). */
export function testValue(line: TestLine): string {
  return line.isDurationBased ? metresText(line.distanceM) : durationMsText(line.timeMs);
}
