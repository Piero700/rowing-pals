// The tests a coach can type a score in for (2k, 5k, 6k, 30′ and the club's own) and how a typed-in best reads.
import { metresText } from "../../lib/format";
import { durationMsText } from "../rules/coachingRules";
import type { ClubTestRow } from "./rowersService";

/** A test the form offers. A distance test fixes the metres and the coach types the time; a timed test fixes the time and the
 *  coach types the metres. */
export interface TestChoice {
  key: string;
  label: string;
  distanceM: number | null;
  durationMs: number | null;
}

/** 2k, 5k, 6k and 30′, then the club's tests (the same order the iPhone's pickers use). */
export function testChoices(club: readonly ClubTestRow[]): TestChoice[] {
  return [
    { key: "2k", label: "2k", distanceM: 2000, durationMs: null },
    { key: "5k", label: "5k", distanceM: 5000, durationMs: null },
    { key: "6k", label: "6k", distanceM: 6000, durationMs: null },
    { key: "30min", label: "30′", distanceM: null, durationMs: 1_800_000 },
    ...club.map((t) => ({ key: `club:${t.id}`, label: t.label, distanceM: t.distanceM, durationMs: t.durationMs })),
  ];
}

const DISTANCES: Record<number, string> = { 500: "500m", 1000: "1k", 2000: "2k", 5000: "5k", 6000: "6k", 10000: "10k" };
const DURATIONS: Record<number, string> = { 240_000: "4′", 1_800_000: "30′", 3_600_000: "60′" };

/** What a typed-in best is called ("2k", "30′"; any other distance as its metres). */
export function bestLabel(distanceM: number, timeMs: number): string {
  return DISTANCES[distanceM] ?? DURATIONS[timeMs] ?? metresText(distanceM);
}

/** Its value: the metres for a timed test, the time otherwise. */
export function bestValue(distanceM: number, timeMs: number): string {
  if (DISTANCES[distanceM] === undefined && DURATIONS[timeMs] !== undefined) return metresText(distanceM);
  return durationMsText(timeMs);
}

/** Port of the SQL `entered_test_key(distance, time)` (2026-12-11-entered-bests.sql): the standard test a best is, if any:
 *  an exact distance first, then an exact time. A club test that matches neither has no key, so no test board. */
export function enteredTestKey(distanceM: number, timeMs: number): string | null {
  const byDistance: Record<number, string> = { 500: "500m", 1000: "1k", 2000: "2k", 5000: "5k", 6000: "6k", 10000: "10k" };
  const byTime: Record<number, string> = { 240_000: "4min", 1_800_000: "30min", 3_600_000: "60min" };
  return byDistance[distanceM] ?? byTime[timeMs] ?? null;
}

/** The standard distance a typed number of metres is (5000 -> "5k"), for the warning on a timed club test. */
export function standardDistanceName(distanceM: number): string | null {
  return DISTANCES[distanceM] ?? null;
}

/** The database's own limits (coach_set_declared_best), said before Save instead of after. */
export function limitMessage(distanceM: number | null, durationMs: number | null, day: string, earliest: string, latest: string): string | null {
  if (distanceM !== null && (distanceM < 100 || distanceM > 100_000)) return "The distance must be between 100 and 100,000 metres.";
  if (durationMs !== null && (durationMs < 10_000 || durationMs > 36_000_000)) return "The time must be between 10 seconds and 10 hours.";
  if (day < earliest || day > latest) return "The date must be between 1 January 2000 and today.";
  return null;
}
