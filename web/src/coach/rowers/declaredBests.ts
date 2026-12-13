// The tests a coach can type a score in for (2k, 5k, 6k, 30′ and the club's own) and how a typed-in best reads.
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
  return DISTANCES[distanceM] ?? DURATIONS[timeMs] ?? `${distanceM.toLocaleString("en-GB")}m`;
}

/** Its value: the metres for a timed test, the time otherwise. */
export function bestValue(distanceM: number, timeMs: number): string {
  if (DISTANCES[distanceM] === undefined && DURATIONS[timeMs] !== undefined) return `${distanceM.toLocaleString("en-GB")}m`;
  return durationMsText(timeMs);
}
