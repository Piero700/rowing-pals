// The parts of Core/Services/WorkoutRules.swift the share picture needs (Rowing PalsTests/WorkoutRulesTests.swift has the rest).
import { describe, expect, it } from "vitest";
import type { WorkoutPiece } from "./calendarTypes";
import { clock, covers, piecesSummary, rateText, restText, rowedReps, splitText, status, valueText, whenText, type LinkedSegment } from "./workoutRules";

const piece = (o: Partial<WorkoutPiece> = {}): WorkoutPiece => ({ kind: "distance", value: 2000, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null, ...o });

describe("workoutRules (share picture subset)", () => {
  it("valueTextShowsMetresOrMinutes", () => {
    expect(valueText(piece())).toBe("2,000m");
    expect(valueText(piece({ kind: "time", value: 1_200_000 }))).toBe("20:00");
    expect(valueText(piece({ kind: "time", value: 3_600_000 }))).toBe("60:00");
  });
  it("piecesSummaryJoinsPieces", () => {
    expect(piecesSummary([])).toBeNull();
    expect(piecesSummary([piece({ reps: 3 }), piece({ kind: "time", value: 600_000, reps: 1 })])).toBe("3 × 2,000m + 1 × 10:00");
  });
  it("rateTextIsABandOrOneRate", () => {
    expect(rateText(piece({ rateMin: 26, rateMax: 28 }))).toBe("26–28");
    expect(rateText(piece({ rateMin: 26, rateMax: 26 }))).toBe("26");
    expect(rateText(piece({ rateMax: 24 }))).toBe("24");
    expect(rateText(piece())).toBeNull();
    expect(rateText([piece(), piece({ rateMin: 18 })])).toBe("18");
  });
  it("restTextIsTheFirstRest", () => {
    expect(restText([piece({ restMs: 0 }), piece({ restMs: 300_000 })])).toBe("5:00");
    expect(restText([piece()])).toBeNull();
  });
  it("splitAndClockText", () => {
    expect(splitText(102_000)).toBe("1:42");
    expect(splitText(125_400)).toBe("2:05.4");
    expect(clock(300_000)).toBe("5:00");
    expect(clock(3_600_000)).toBe("1:00:00");
  });
  it("whenTextHasTheDayAndTime", () => {
    expect(whenText({ workoutDate: "2026-11-25", startTime: "06:30:00" })).toBe("Wed 25 Nov · 06:30");
    expect(whenText({ workoutDate: "2026-11-28", startTime: null })).toBe("Sat 28 Nov");
  });
});

// Copied from Rowing PalsTests/WorkoutRulesTests.swift ("Done, partly, not yet" and "Absent"), same names.
describe("workoutRules (rowed reps and status)", () => {
  const segment = (distance: number, timeMs: number, o: { label?: string; position?: number; day?: string; rep?: number | null } = {}): LinkedSegment => ({
    sessionDate: o.day ?? "2026-10-06", position: o.position ?? 0, label: o.label ?? "main", distanceM: distance, timeMs,
    splitMs: Math.trunc(timeMs / (distance / 500)), rate: 27, repDistanceM: o.rep ?? null,
  });
  const threeByTwoK = [piece({ reps: 3, restMs: 300_000 })];

  it("noLinkedSessionIsNotYet", () => {
    expect(status(threeByTwoK, [], false)).toEqual({ kind: "notYet" });
  });
  it("everyRepRowedIsDone", () => {
    const segments = [0, 1, 2].map((i) => segment(2000, 410_000, { position: i }));
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "done" });
  });
  it("notCompletingTheWholeWorkoutIsPartly", () => {
    const segments = [0, 1].map((i) => segment(2000, 410_000, { position: i }));
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "partly", completed: 2, total: 3 });
    // A rep cut short doesn't count.
    const short = [segment(2000, 410_000), segment(2000, 410_000, { position: 1 }), segment(1500, 300_000, { position: 2 })];
    expect(status(threeByTwoK, short, true)).toEqual({ kind: "partly", completed: 2, total: 3 });
  });
  it("aWorkoutWithoutPiecesIsDoneByAnyLinkedSession", () => {
    expect(status([], [segment(5000, 1_300_000)], true)).toEqual({ kind: "done" });
  });
  it("warmUpsAndCoolDownsNeverCount", () => {
    const segments = [
      segment(2000, 520_000, { label: "warmup", position: 0 }),
      segment(2000, 410_000, { position: 1 }),
      segment(2000, 520_000, { label: "cooldown", position: 2 }),
    ];
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "partly", completed: 1, total: 3 });
  });
  it("anIntervalPhotoCountsAsItsReps", () => {
    // One photo of 3 × 2,000m with a rep distance.
    const segments = [segment(6000, 1_230_000, { rep: 2000 })];
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "done" });
    expect(rowedReps(threeByTwoK, segments).filter((r) => r !== null)).toHaveLength(3);
  });
  it("monitorRoundingStillCompletesARep", () => {
    // A 2,000m piece read as 1,985m (within 1%) and a 20:00 piece stopped at 19:58.
    expect(covers(segment(1985, 410_000), { kind: "distance", value: 2000 })).toBe(true);
    expect(covers(segment(1900, 400_000), { kind: "distance", value: 2000 })).toBe(false);
    expect(covers(segment(5200, 1_198_000), { kind: "time", value: 1_200_000 })).toBe(true);
  });
  it("linkedPiecesFillRepsInTheOrderTheyWereRowed", () => {
    const pieces = [piece({ reps: 1 }), piece({ value: 500, reps: 2 })];
    const segments = [segment(500, 95_000, { position: 2 }), segment(2000, 410_000, { position: 0 }), segment(500, 96_000, { position: 3 })];
    expect(rowedReps(pieces, segments).map((r) => r?.splitMs)).toEqual([102_500, 95_000, 96_000]);
  });
  it("nothingLinkedAfterTheDayIsAbsent", () => {
    expect(status(threeByTwoK, [], false, true)).toEqual({ kind: "absent" });
    expect(status(threeByTwoK, [], false, false)).toEqual({ kind: "notYet" });
    // Something linked is never absent, even once the day is over.
    const two = [segment(2000, 420_000), segment(2000, 420_000, { position: 1 })];
    expect(status(threeByTwoK, two, true, true)).toEqual({ kind: "partly", completed: 2, total: 3 });
  });
});
