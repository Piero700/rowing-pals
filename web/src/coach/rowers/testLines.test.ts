import { describe, expect, it } from "vitest";
import type { RowerTestRow } from "./rowersService";
import { catalogue, STANDARD_TESTS, testDetail, testLines, testValue } from "./testLines";

const row = (key: string, o: Partial<RowerTestRow>): RowerTestRow => ({
  user_id: "ann", distance_key: key, distance_m: 2000, time_ms: 430_000, split_ms: 107_500, set_at: "2026-09-01T09:00:00Z", ...o,
});

describe("testLines", () => {
  it("giveTheLatestResultPerTestInTheCataloguesOrder", () => {
    const lines = testLines(
      [row("2k", { time_ms: 425_200, set_at: "2026-09-14T09:00:00Z" }), row("500m", { distance_m: 500, time_ms: 90_000 }), row("2k", { time_ms: 440_000, set_at: "2026-05-01T09:00:00Z" })],
      STANDARD_TESTS,
    );
    expect(lines.map((l) => l.key)).toEqual(["500m", "2k"]);
    expect(lines[1].timeMs).toBe(425_200);
  });

  it("aDistanceTestsBestIsItsFastestTime", () => {
    const [best] = testLines([row("2k", { time_ms: 425_200, set_at: "2026-09-14T09:00:00Z" }), row("2k", { time_ms: 440_000, set_at: "2026-05-01T09:00:00Z" })], STANDARD_TESTS);
    expect(best.isBest).toBe(true);
    const [slower] = testLines([row("2k", { time_ms: 445_000, set_at: "2026-09-14T09:00:00Z" }), row("2k", { time_ms: 440_000, set_at: "2026-05-01T09:00:00Z" })], STANDARD_TESTS);
    expect(slower.isBest).toBe(false);
  });

  it("aTimedTestsBestIsItsLongestDistance", () => {
    const [best] = testLines([row("30min", { distance_m: 7600, set_at: "2026-09-14T09:00:00Z" }), row("30min", { distance_m: 7500, set_at: "2026-05-01T09:00:00Z" })], STANDARD_TESTS);
    expect(best.isBest).toBe(true);
    expect(best.isDurationBased).toBe(true);
    expect(testValue(best)).toBe("7,600 m");
  });

  it("clubTestsFollowTheStandardNineKeyedByTheirLowerCaseId", () => {
    const tests = catalogue([{ id: "ABC-1", label: "3k", distanceM: 3000, durationMs: null }, { id: "DEF-2", label: "20min", distanceM: null, durationMs: 1_200_000 }]);
    expect(tests.slice(0, 9)).toEqual(STANDARD_TESTS);
    expect(tests.slice(9)).toEqual([
      { key: "club:abc-1", label: "3k", isDurationBased: false },
      { key: "club:def-2", label: "20min", isDurationBased: true },
    ]);
    expect(testLines([row("club:abc-1", {})], tests).map((l) => l.label)).toEqual(["3k"]);
    // A deleted club test's results have no entry and no line.
    expect(testLines([row("club:gone", {})], tests)).toEqual([]);
  });

  it("detailNamesTheDayPowerAndWattsPerKilo", () => {
    const [line] = testLines([row("2k", { split_ms: 106_300, set_at: "2026-09-14T09:00:00Z" })], STANDARD_TESTS);
    expect(testDetail(line, 74)).toBe("14 Sep · 291 W · 3.94 W/kg");
    // No weight from the database, or a zero one, never divides.
    expect(testDetail(line, null)).toBe("14 Sep · 291 W");
    expect(testDetail(line, 0)).toBe("14 Sep · 291 W");
    expect(testValue(line)).toBe("7:10.0");
  });

  it("noSplitMeansNoPower", () => {
    const [line] = testLines([row("2k", { split_ms: 0 })], STANDARD_TESTS);
    expect(testDetail(line, 74)).toBe("1 Sep");
  });
});
