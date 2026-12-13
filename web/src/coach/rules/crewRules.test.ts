// Port of Rowing PalsTests/CrewRulesTests.swift. Left out (UI-only, they exercise the SwiftUI boat drawing:
// RaceBoatGeometry, RaceBoatDrawing and Tokens): eightFillsThePaneWithinCap, pairIsCappedNotStretched,
// narrowWidthNeverShrinksBelowThePhoneScale, timesGrowTheSeatButtonRows.
import { describe, expect, it } from "vitest";
import { predictedTime, seatTimes } from "./crewRules";

describe("CrewRules", () => {
  it("seatTimesFollowTheSeats", () => {
    const times = seatTimes(new Map([[1, "a"], [2, "b"]]), new Map([["a", 421]]));
    expect(times).toEqual(new Map([[1, "7:01"]]));
  });

  it("predictedTimeRoundsToTheSecond", () => {
    expect(predictedTime(420.4)).toBe("7:00");
    expect(predictedTime(419.5)).toBe("7:00");
    expect(predictedTime(null)).toBeNull();
  });
});
