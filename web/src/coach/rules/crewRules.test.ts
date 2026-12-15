// Port of Rowing PalsTests/CrewRulesTests.swift (same test names). The four drawing cases run against the web's
// geometry (raceBoatGeometry) and layout (raceBoatLayout).
import { describe, expect, it } from "vitest";
import { CREW_POINTS_PER_METRE_MAX, RACE } from "../tokens";
import { raceBoatGeometry } from "../boats/drawing/raceBoatGeometry";
import { fittedPointsPerMetre, predictedTime, seatTimes } from "./crewRules";

describe("CrewRules", () => {
  it("eightFillsThePaneWithinCap", () => {
    const ppm = fittedPointsPerMetre(700, "8+");
    expect(ppm).toBeGreaterThan(RACE.crewPointsPerMetre);
    expect(ppm).toBeLessThanOrEqual(CREW_POINTS_PER_METRE_MAX);
    const geometry = raceBoatGeometry("8+", ppm);
    expect(Math.abs(geometry.boatWidth - 700)).toBeLessThan(1);
  });

  it("pairIsCappedNotStretched", () => {
    expect(fittedPointsPerMetre(926, "2-")).toBe(CREW_POINTS_PER_METRE_MAX);
  });

  it("narrowWidthNeverShrinksBelowThePhoneScale", () => {
    expect(fittedPointsPerMetre(300, "8+")).toBe(RACE.crewPointsPerMetre);
  });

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
