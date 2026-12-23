import type { PieceLabel } from "./draft";

/* Ports of the iPhone's StandardTest, ClubTest, ErgEvent and AutoRanking: which pieces count for which test. */

export type Test = { key: string; label: string; distanceM: number | null; durationMs: number | null };
export type ClubTestRow = { id: string; label: string; distance_m: number | null; duration_ms: number | null };

const distance = (key: string, distanceM: number): Test => ({ key, label: key, distanceM, durationMs: null });
const timed = (minutes: number): Test => ({ key: `${minutes}min`, label: `${minutes}min`, distanceM: null, durationMs: minutes * 60_000 });
export const STANDARD_TESTS: readonly Test[] = [
  distance("500m", 500), distance("1k", 1000), distance("2k", 2000), distance("5k", 5000), distance("6k", 6000), distance("10k", 10_000), timed(4), timed(30), timed(60),
];

export const clubTest = (row: ClubTestRow): Test => ({ key: `club:${row.id.toLowerCase()}`, label: row.label, distanceM: row.duration_ms === null ? row.distance_m : null, durationMs: row.duration_ms });
/** Distances shortest first, then times shortest first. */
export const sortTests = (tests: readonly Test[]) =>
  [...tests].sort((a, b) => Number(a.durationMs !== null) - Number(b.durationMs !== null) || (a.distanceM ?? a.durationMs ?? 0) - (b.distanceM ?? b.durationMs ?? 0));

/** How far a timed piece may stop from its target: 2 s or 1%, whichever is bigger, but never more than 5%. */
const finishTolerance = (targetMs: number) => Math.max(Math.min(2000, Math.trunc(targetMs / 20)), Math.trunc(targetMs / 100));

/** Whether a piece counts for this target: the exact distance, or the time within the finish-line tolerance. */
export function accepts(target: Pick<Test, "distanceM" | "durationMs">, distanceM: number, timeMs: number): boolean {
  if (target.distanceM !== null) return distanceM === target.distanceM;
  return target.durationMs !== null && Math.abs(timeMs - target.durationMs) <= finishTolerance(target.durationMs);
}

/** The standard test a piece looks like, a stray metre or second allowed. Only ever a suggestion. */
export const looksLike = (distanceM: number, timeMs: number): Test | null =>
  STANDARD_TESTS.find((test) =>
    test.distanceM !== null
      ? Math.abs(distanceM - test.distanceM) <= Math.max(5, Math.trunc(test.distanceM * 0.01))
      : Math.abs(timeMs - test.durationMs!) <= Math.max(2000, Math.trunc(test.durationMs! * 0.01))) ?? null;

export function testProblem(test: Test, distanceM: number, timeMs: number): string | null {
  if (accepts(test, distanceM, timeMs)) return null;
  return test.distanceM !== null
    ? `A ${test.label} test must be exactly ${test.distanceM.toLocaleString("en-GB")}m.`
    : `A ${test.label} test must be ${test.label} long.`;
}

export type ErgEvent = { id: string; title: string; distance_m: number | null; duration_ms: number | null; starts_at: string; ends_at: string };
export const eventAccepts = (event: ErgEvent, distanceM: number, timeMs: number) => accepts({ distanceM: event.distance_m, durationMs: event.duration_ms }, distanceM, timeMs);
/** "2k", "750m", "30min", "1min 30s". */
export function eventPiece(event: ErgEvent): string {
  if (event.distance_m !== null) return event.distance_m % 1000 === 0 ? `${event.distance_m / 1000}k` : `${event.distance_m}m`;
  const seconds = Math.trunc((event.duration_ms ?? 0) / 1000);
  if (seconds % 60 === 0) return `${seconds / 60}min`;
  return seconds < 60 ? `${seconds}s` : `${Math.trunc(seconds / 60)}min ${seconds % 60}s`;
}

export type Effort = { distanceM: number; timeMs: number };
export type RankedPiece = Effort & { pieceId: string; label: PieceLabel; isInterval: boolean; reps: readonly Effort[] };
export type RankedResult = Effort & { key: string; pieceId: string; splitMs: number };

const isBetter = (test: Test, a: Effort, b: Effort) => (test.durationMs !== null ? a.distanceM > b.distanceM : a.timeMs < b.timeMs);

/**
 * The session's best result for every test any Main or Extra piece, or any rep, meets. An interval workout's total never
 * counts, nor do warm-ups and cool-downs. The database's `backfill_test_results` has the same rules.
 */
export function rankedResults(pieces: readonly RankedPiece[], tests: readonly Test[]): RankedResult[] {
  return tests.flatMap((test) => {
    let best: RankedResult | null = null;
    for (const piece of pieces) {
      if (piece.label !== "main" && piece.label !== "extra") continue;
      for (const effort of piece.isInterval ? piece.reps : [piece]) {
        const { distanceM, timeMs } = effort;
        if (distanceM <= 0 || timeMs <= 0 || !accepts(test, distanceM, timeMs) || (best && !isBetter(test, effort, best))) continue;
        best = { key: test.key, pieceId: piece.pieceId, distanceM, timeMs, splitMs: Math.round(timeMs / (distanceM / 500)) };
      }
    }
    return best ? [best] : [];
  });
}

/** Whether it beats every earlier result for its test. The first result for a test is a best. */
export const isNewBest = (result: Effort, test: Test, earlier: readonly Effort[]) => earlier.every((other) => isBetter(test, result, other));
