/** Adding a club test (port of the rules in Core/Models/ClubTest.swift, decision 28): the same limits and words as
 * `create_club_test`, said before the admin presses Add. */

export const distanceRange = { min: 100, max: 100_000 } as const;
export const secondsRange = { min: 10, max: 7200 } as const;

const STANDARD_DISTANCES = [500, 1000, 2000, 5000, 6000, 10000];
const STANDARD_SECONDS = [240, 1800, 3600];

/** "750m", "3k", "30s", "20min": a time in whole minutes is named in minutes, anything else in seconds. */
export function label(distanceM: number | null, seconds: number | null): string | null {
  if (distanceM !== null) return distanceM % 1000 === 0 ? `${distanceM / 1000}k` : `${distanceM}m`;
  if (seconds === null) return null;
  return seconds % 60 === 0 ? `${seconds / 60}min` : `${seconds}s`;
}

/** Why a new test can't be added, or null if it can. */
export function problem(distanceM: number | null, seconds: number | null, existing: readonly { label: string }[]): string | null {
  if (distanceM !== null) {
    if (distanceM < distanceRange.min || distanceM > distanceRange.max) return "A distance test must be between 100 m and 100,000 m.";
  } else if (seconds !== null) {
    if (seconds < secondsRange.min || seconds > secondsRange.max) return "A timed test must be from 10 seconds to 120 minutes.";
  } else {
    return "Enter a distance or a time.";
  }
  const standard = distanceM !== null ? STANDARD_DISTANCES.includes(distanceM) : STANDARD_SECONDS.includes(seconds ?? -1);
  if (standard) return "That’s already a standard test.";
  const name = label(distanceM, seconds);
  if (name !== null && existing.some((t) => t.label.toLowerCase() === name.toLowerCase())) return `Your club already has a ${name} test.`;
  return null;
}

/** Distance tests shortest first, then timed tests shortest first: the standard grid's order (ClubTest.sorted). */
export function sorted<T extends { distanceM: number | null; durationMs: number | null }>(tests: readonly T[]): T[] {
  return [...tests].sort((a, b) => {
    if (a.distanceM !== null && b.distanceM !== null) return a.distanceM - b.distanceM;
    if (a.distanceM !== null) return -1;
    if (b.distanceM !== null) return 1;
    return (a.durationMs ?? 0) - (b.durationMs ?? 0);
  });
}
