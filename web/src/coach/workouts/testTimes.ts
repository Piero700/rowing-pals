// Counts as their 2k (decision 130): which typed results on a test day can be saved as test times, and what saving one changes.
// The database decides the same way (`record_entered_test`); this says it before the coach saves. Pure.
import { metresText } from "../../lib/format";
import { durationMsText } from "../rules/coachingRules";
import type { WorkoutPiece } from "../rules/calendarTypes";
import type { Cell, NotepadScore, StandardTest } from "../rules/notepadRules";
import { enteredTestKey } from "../rowers/declaredBests";
import type { EnteredTest } from "../rowers/enteredTests";

/** A test result: the time for a distance test, the metres for a timed one, always with the other as the test fixes it. */
export interface TestResult {
  distanceM: number;
  timeMs: number;
}

export const isTimed = (test: StandardTest): boolean => test.target.kind === "duration";

/** The piece that is the test: the only one of its exact distance or time. Null when there is none, or more than one. */
export function testRep(test: StandardTest | null, reps: readonly (WorkoutPiece | null)[]): number | null {
  if (test === null) return null;
  const { target } = test;
  const found = reps.flatMap((p, i) => {
    if (p === null) return [];
    return (target.kind === "distance" ? p.kind === "distance" && p.value === target.m : p.kind === "time" && p.value === target.ms) ? [i] : [];
  });
  return found.length === 1 ? found[0] : null;
}

/** What a rower's box on the test piece can do. */
export type TestCell =
  | { kind: "none" }
  /** Their own post has it, which counts by itself. */
  | { kind: "posted" }
  /** Only a split was typed: a test needs its time, or its metres. */
  | { kind: "needs"; what: "time" | "metres" }
  /** A whole distance in a timed test is another test (5,000 m in 30 minutes is a 5k), so the board can't hold it. */
  | { kind: "clash"; distanceM: number }
  | { kind: "ready"; result: TestResult };

export function testCell(test: StandardTest, cell: Cell, score: NotepadScore | null): TestCell {
  if (cell.kind === "posted") return { kind: "posted" };
  if (cell.kind !== "noted" || score === null) return { kind: "none" };
  const { target } = test;
  if (target.kind === "distance") {
    return score.timeMs === null ? { kind: "needs", what: "time" } : { kind: "ready", result: { distanceM: target.m, timeMs: score.timeMs } };
  }
  if (score.distanceM === null) return { kind: "needs", what: "metres" };
  const result = { distanceM: score.distanceM, timeMs: target.ms };
  return enteredTestKey(result.distanceM, result.timeMs) === test.key ? { kind: "ready", result } : { kind: "clash", distanceM: score.distanceM };
}

export const sameResult = (a: TestResult, b: TestResult): boolean => a.distanceM === b.distanceM && a.timeMs === b.timeMs;
export const resultText = (test: StandardTest, r: TestResult): string => (isTimed(test) ? metresText(r.distanceM) : durationMsText(r.timeMs));
/** Positive when `a` is better than `b`. */
const better = (test: StandardTest, a: TestResult, b: TestResult): number => (isTimed(test) ? a.distanceM - b.distanceM : b.timeMs - a.timeMs);

/** Everything a rower has at a test: typed-in times, oldest first, and photographed results. */
export interface Standing {
  entered: readonly EnteredTest[];
  photos: readonly (TestResult & { setAt: string })[];
}

/** The time this session last saved for a rower, if any. */
export const savedFrom = (standing: Standing | undefined, workoutId: string): EnteredTest | null =>
  standing?.entered.filter((e) => e.workoutId === workoutId).at(-1) ?? null;

export interface TestChange {
  /** Their latest result before this one, typed or photographed: what their level was. */
  was: TestResult | null;
  /** Their best before this one. */
  best: TestResult | null;
  isPB: boolean;
  /** It becomes the entered time on the board: nothing typed in is from a later day. */
  isCurrent: boolean;
}

/** What saving `result`, rowed on `day` in this session, does. A time this session saved before is being corrected, so it
 *  counts for nothing here. */
export function testChange(test: StandardTest, result: TestResult, day: string, workoutId: string, standing: Standing): TestChange {
  const entered = standing.entered.filter((e) => e.workoutId !== workoutId);
  const others = [
    ...entered.map((e) => ({ result: e as TestResult, at: new Date(`${e.setOn}T23:59:59`).getTime() })),
    ...standing.photos.map((p) => ({ result: p as TestResult, at: new Date(p.setAt).getTime() })),
  ];
  const was = others.reduce<(typeof others)[number] | null>((a, b) => (a === null || b.at >= a.at ? b : a), null)?.result ?? null;
  const best = others.reduce<TestResult | null>((a, b) => (a === null || better(test, b.result, a) > 0 ? b.result : a), null);
  return {
    was, best,
    isPB: best === null || better(test, result, best) > 0,
    isCurrent: entered.every((e) => e.setOn <= day),
  };
}

/** "was 6:31.0: new PB", "was 6:35.0: current level, PB stays 6:35.0". */
export function changeText(test: StandardTest, result: TestResult, c: TestChange): string {
  const was = c.was === null ? "" : `was ${resultText(test, c.was)}: `;
  if (c.isPB) {
    const words = c.best === null ? `first ${test.label}, their PB` : "new PB";
    return `${was}${words}${c.isCurrent ? "" : "; a later time stays their current level"}`;
  }
  const best = c.best!;
  const pb = better(test, result, best) === 0 ? "the same as their PB" : `PB stays ${resultText(test, best)}`;
  return `${was}${c.isCurrent ? "current level" : "goes in their history, a later time stays their current level"}, ${pb}`;
}
