import { describe, expect, it } from "vitest";
import { finishTolerance } from "./challengeRules";
import { label, problem, sorted } from "./clubTestRules";

const clubTest = (label: string, o: { distanceM?: number; durationMs?: number } = {}) => ({ id: label, label, distanceM: o.distanceM ?? null, durationMs: o.durationMs ?? null });

// Port of Rowing PalsTests/ClubTestTests.swift: the parts the Club page uses (names, checks, order, finish tolerance).
describe("ClubTestTests", () => {
  it("namesFollowTheStandardTilesStyle", () => {
    expect(label(750, null)).toBe("750m");
    expect(label(3000, null)).toBe("3k");
    expect(label(1500, null)).toBe("1500m");
    expect(label(null, 1200)).toBe("20min");
    expect(label(null, 30)).toBe("30s");
    expect(label(null, 90)).toBe("90s");
    expect(label(null, 120)).toBe("2min");
    expect(label(null, null)).toBeNull();
  });

  it("standardTestsCannotBeAddedAgain", () => {
    expect(problem(2000, null, [])).toBe("That’s already a standard test.");
    expect(problem(null, 1800, [])).toBe("That’s already a standard test.");
    expect(problem(3000, null, [])).toBeNull();
    expect(problem(null, 1200, [])).toBeNull();
    expect(problem(null, 240, [])).toBe("That’s already a standard test.");
    expect(problem(null, 30, [])).toBeNull();
  });

  it("aClubCannotHaveTheSameTestTwice", () => {
    const existing = [clubTest("750m", { distanceM: 750 })];
    expect(problem(750, null, existing)).toBe("Your club already has a 750m test.");
    expect(problem(1500, null, existing)).toBeNull();
  });

  it("limitsMatchTheDatabase", () => {
    expect(problem(99, null, [])).not.toBeNull();
    expect(problem(100_001, null, [])).not.toBeNull();
    expect(problem(null, 9, [])).not.toBeNull();
    expect(problem(null, 7201, [])).not.toBeNull();
    expect(problem(null, null, [])).toBe("Enter a distance or a time.");
    // The words the database and the iPhone use.
    expect(problem(99, null, [])).toBe("A distance test must be between 100 m and 100,000 m.");
    expect(problem(null, 9, [])).toBe("A timed test must be from 10 seconds to 120 minutes.");
  });

  it("shortTimedTestsHaveATighterFinish", () => {
    // The finish-line tolerance a 30-second test allows is 1.5 s; the standard tests keep their 2 s / 1% rule.
    expect(finishTolerance(30_000)).toBe(1500);
    expect(finishTolerance(4 * 60_000)).toBe(2400);
    expect(finishTolerance(30 * 60_000)).toBe(18_000);
    expect(finishTolerance(60_000)).toBe(2000);
  });

  it("distancesComeFirstThenTimesShortestFirst", () => {
    const tests = [
      clubTest("20min", { durationMs: 20 * 60_000 }),
      clubTest("3k", { distanceM: 3000 }),
      clubTest("12min", { durationMs: 12 * 60_000 }),
      clubTest("750m", { distanceM: 750 }),
    ];
    expect(sorted(tests).map((t) => t.label)).toEqual(["750m", "3k", "12min", "20min"]);
  });
});
