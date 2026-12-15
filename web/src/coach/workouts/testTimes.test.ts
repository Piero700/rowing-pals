import { describe, expect, it } from "vitest";
import { STANDARD_TESTS, type NotepadScore } from "../rules/notepadRules";
import type { WorkoutPiece } from "../rules/calendarTypes";
import type { EnteredTest } from "../rowers/enteredTests";
import { changeText, savedFrom, testCell, testChange, testRep, type Standing, type TestResult } from "./testTimes";

const twoK = STANDARD_TESTS.find((t) => t.key === "2k")!;
const half = STANDARD_TESTS.find((t) => t.key === "30min")!;
const piece = (kind: "distance" | "time", value: number): WorkoutPiece => ({ kind, value, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null });
const score = (o: Partial<NotepadScore> = {}): NotepadScore => ({
  workoutId: "w", userId: "a", pieceIndex: 0, splitMs: 97_000, timeMs: 388_000, distanceM: null, rate: null, satOut: false, source: "typed", splits500Ms: null, ...o,
});
const time = (timeMs: number): TestResult => ({ distanceM: 2000, timeMs });
const entered = (timeMs: number, setOn: string, workoutId: string | null = null): EnteredTest => ({
  id: `${setOn}-${timeMs}`, userId: "a", key: "2k", distanceM: 2000, timeMs, setOn, createdAt: `${setOn}T12:00:00Z`, workoutId,
});
const says = (ms: number, standing: Standing, day = "2026-12-14") => changeText(twoK, time(ms), testChange(twoK, time(ms), day, "w", standing));

describe("which piece is the test", () => {
  it("is the only one of its exact distance or time", () => {
    expect(testRep(twoK, [piece("distance", 2000)])).toBe(0);
    expect(testRep(twoK, [piece("distance", 1000), piece("distance", 2000)])).toBe(1);
    expect(testRep(twoK, [piece("distance", 2000), piece("distance", 2000)])).toBeNull();
    expect(testRep(twoK, [piece("distance", 1900)])).toBeNull();
    expect(testRep(half, [piece("time", 1_800_000)])).toBe(0);
    expect(testRep(null, [piece("distance", 2000)])).toBeNull();
    expect(testRep(twoK, [null])).toBeNull();
  });
});

describe("what can be saved", () => {
  const noted = { kind: "noted" as const, splitMs: 97_000 };
  it("a distance test needs a time, never a split", () => {
    expect(testCell(twoK, noted, score())).toEqual({ kind: "ready", result: time(388_000) });
    expect(testCell(twoK, noted, score({ timeMs: null }))).toEqual({ kind: "needs", what: "time" });
  });
  it("a timed test needs metres", () => {
    expect(testCell(half, noted, score({ timeMs: null, distanceM: 7501 }))).toEqual({ kind: "ready", result: { distanceM: 7501, timeMs: 1_800_000 } });
    expect(testCell(half, noted, score({ timeMs: null }))).toEqual({ kind: "needs", what: "metres" });
  });
  it("metres that make it another test can't be saved, so they never stop the rest", () => {
    expect(testCell(half, noted, score({ timeMs: null, distanceM: 6000 }))).toEqual({ kind: "clash", distanceM: 6000 });
  });
  it("a post counts by itself, and nothing in is nothing to save", () => {
    expect(testCell(twoK, { kind: "posted", splitMs: 97_000 }, score())).toEqual({ kind: "posted" });
    expect(testCell(twoK, { kind: "empty" }, null)).toEqual({ kind: "none" });
    expect(testCell(twoK, { kind: "satOut" }, score({ satOut: true }))).toEqual({ kind: "none" });
  });
});

describe("what saving changes", () => {
  it("a faster time is a new PB", () => {
    expect(says(388_000, { entered: [entered(391_000, "2026-10-01")], photos: [] })).toBe("was 6:31.0: new PB");
  });
  it("a slower one is the current level, and the PB stays", () => {
    expect(says(400_000, { entered: [entered(395_000, "2026-10-01")], photos: [] })).toBe("was 6:35.0: current level, PB stays 6:35.0");
  });
  it("the PB is the best of everything: an older entered time, or a photographed one", () => {
    const standing = { entered: [entered(390_000, "2026-03-01"), entered(398_000, "2026-10-01")], photos: [] };
    expect(says(394_000, standing)).toBe("was 6:38.0: current level, PB stays 6:30.0");
    const photo = { entered: [entered(398_000, "2026-10-01")], photos: [{ ...time(389_000), setAt: "2026-11-20T09:00:00Z" }] };
    expect(says(394_000, photo)).toBe("was 6:29.0: current level, PB stays 6:29.0");
  });
  it("typed counts after a photograph of the same day", () => {
    const standing = { entered: [entered(400_000, "2026-12-01")], photos: [{ ...time(391_000), setAt: "2026-12-01T09:00:00" }] };
    expect(says(402_000, standing)).toBe("was 6:40.0: current level, PB stays 6:31.0");
  });
  it("the same time again is no PB", () => {
    expect(says(395_000, { entered: [entered(395_000, "2026-10-01")], photos: [] })).toBe("was 6:35.0: current level, the same as their PB");
  });
  it("a first result is their PB", () => {
    expect(says(395_000, { entered: [], photos: [] })).toBe("first 2k, their PB");
  });
  it("an older session than their entered time goes in the history", () => {
    const standing = { entered: [entered(395_000, "2026-12-15")], photos: [] };
    expect(says(400_000, standing)).toContain("goes in their history, a later time stays their current level, PB stays 6:35.0");
    expect(says(390_000, standing)).toBe("was 6:35.0: new PB; a later time stays their current level");
  });
  it("correcting what this session saved compares with the rest, not with the mistake", () => {
    const standing = { entered: [entered(395_000, "2026-10-01"), entered(330_000, "2026-12-14", "w")], photos: [] };
    expect(savedFrom(standing, "w")?.timeMs).toBe(330_000);
    expect(says(390_000, standing)).toBe("was 6:35.0: new PB");
  });
  it("a timed test goes by metres", () => {
    const now = { distanceM: 7600, timeMs: 1_800_000 };
    const before = { ...entered(1_800_000, "2026-10-01"), key: "30min", distanceM: 7500 };
    expect(changeText(half, now, testChange(half, now, "2026-12-14", "w", { entered: [before], photos: [] }))).toBe("was 7,500 m: new PB");
  });
});
