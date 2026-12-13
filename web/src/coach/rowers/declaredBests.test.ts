import { describe, expect, test } from "vitest";
import { bestLabel, enteredTestKey, limitMessage } from "./declaredBests";

// The cases of the SQL entered_test_key (2026-12-11-entered-bests.sql): an exact distance first, then an exact time.
describe("enteredTestKey", () => {
  test("exactDistancesAreTheStandardTests", () => {
    expect([500, 1000, 2000, 5000, 6000, 10000].map((d) => enteredTestKey(d, 400_000)))
      .toEqual(["500m", "1k", "2k", "5k", "6k", "10k"]);
  });
  test("exactTimesAreTheTimedTests", () => {
    expect([240_000, 1_800_000, 3_600_000].map((t) => enteredTestKey(7500, t))).toEqual(["4min", "30min", "60min"]);
  });
  test("distanceWinsOverTime", () => {
    expect(enteredTestKey(5000, 1_800_000)).toBe("5k");
  });
  test("noToleranceAndOtherScoresHaveNoKey", () => {
    expect(enteredTestKey(2001, 425_200)).toBeNull();
    expect(enteredTestKey(7500, 1_800_100)).toBeNull();
    expect(enteredTestKey(3000, 600_000)).toBeNull();
    expect(enteredTestKey(7500, 1_200_000)).toBeNull();
  });
  test("labels", () => {
    expect(bestLabel(2000, 425_200)).toBe("2k");
  });
  test("limitsUseTheDatabasesWords", () => {
    expect(limitMessage(99, null, "2026-10-07", "2000-01-01", "2026-10-07")).toBe("The distance must be between 100 and 100,000 metres.");
    expect(limitMessage(null, 9_999, "2026-10-07", "2000-01-01", "2026-10-07")).toBe("The time must be between 10 seconds and 10 hours.");
    expect(limitMessage(null, 36_000_001, "2026-10-07", "2000-01-01", "2026-10-07")).toBe("The time must be between 10 seconds and 10 hours.");
    expect(limitMessage(100, 10_000, "2026-10-08", "2000-01-01", "2026-10-07")).toBe("The date must be between 1 January 2000 and today.");
    expect(limitMessage(100_000, 36_000_000, "2000-01-01", "2000-01-01", "2026-10-07")).toBeNull();
  });
});
