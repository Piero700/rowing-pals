// The parts of Core/Services/WorkoutRules.swift the share picture needs (Rowing PalsTests/WorkoutRulesTests.swift has the rest).
import { describe, expect, it } from "vitest";
import type { WorkoutPiece } from "./calendarTypes";
import { clock, piecesSummary, rateText, restText, splitText, valueText, whenText } from "./workoutRules";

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
