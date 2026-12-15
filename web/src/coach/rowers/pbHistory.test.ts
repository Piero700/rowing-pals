import { describe, expect, test } from "vitest";
import { allPoints, currentPB, gainSinceFirstPB, gridValues, metresText, monthYear, pbPoints, shortTitle, valueText, yDomain, type ResultRow } from "./pbHistory";

const distanceTest = { isDurationBased: false };
const timedTest = { isDurationBased: true };
const row = (id: string, set_at: string, time_ms: number, distance_m = 2000): ResultRow => ({ id, set_at, time_ms, distance_m });

describe("pbHistory", () => {
  test("firstResultIsAlwaysAPB", () => {
    expect(allPoints([row("a", "2026-01-10T09:00:00Z", 450_000)], distanceTest)[0].isPB).toBe(true);
  });

  test("distanceTestsPBIsALowerTimeAndTimedTestsAHigherDistance", () => {
    const d = allPoints([row("a", "2026-01-10", 450_000), row("b", "2026-02-10", 460_000), row("c", "2026-03-10", 440_000)], distanceTest);
    expect(d.map((p) => p.isPB)).toEqual([true, false, true]);
    const t = allPoints([row("a", "2026-01-10", 0, 7000), row("b", "2026-02-10", 0, 6900), row("c", "2026-03-10", 0, 7100)], timedTest);
    expect(t.map((p) => p.isPB)).toEqual([true, false, true]);
  });

  test("resultsAreOrderedOldestFirstWhateverOrderTheyComeIn", () => {
    const p = allPoints([row("c", "2026-03-10", 440_000), row("a", "2026-01-10", 450_000)], distanceTest);
    expect(p.map((x) => x.id)).toEqual(["a", "c"]);
  });

  test("currentPBIsTheLastPBAndGainIsAgainstTheFirst", () => {
    const p = allPoints([row("a", "2026-01-10", 450_000), row("b", "2026-02-10", 460_000), row("c", "2026-03-10", 440_000)], distanceTest);
    expect(currentPB(p)?.id).toBe("c");
    expect(gainSinceFirstPB(p)).toBe(10_000);
    expect(gainSinceFirstPB(p.slice(0, 1))).toBeNull();
  });

  test("periodFiltersButFlagsStayFromTheFullHistory", () => {
    const p = allPoints([row("a", "2025-12-01", 450_000), row("b", "2026-05-20", 449_000), row("c", "2026-06-20", 452_000)], distanceTest);
    const now = new Date(2026, 6, 1, 12);
    // Three months back: the 20 May PB is in; "c" is no PB; the December one is out. "b" is a PB only because "a" was set before it.
    expect(pbPoints(p, "threeMonths", now).map((x) => x.id)).toEqual(["b"]);
    expect(pbPoints(p, "sixMonths", now).map((x) => x.id)).toEqual(["b"]);
    expect(pbPoints(p, "all", now).map((x) => x.id)).toEqual(["a", "b"]);
  });

  test("shortTitlesAreUppercaseOrMinutesOrSeconds", () => {
    expect(shortTitle({ key: "2k", label: "2k", isDurationBased: false })).toBe("2K");
    expect(shortTitle({ key: "500m", label: "500m", isDurationBased: false })).toBe("500M");
    expect(shortTitle({ key: "30min", label: "30min", isDurationBased: true })).toBe("30 MIN");
    expect(shortTitle({ key: "club:x", label: "45s", isDurationBased: true })).toBe("45 SEC");
  });

  test("valuesReadAsTimesOrMetres", () => {
    expect(valueText(425_200, false)).toBe("7:05.2");
    expect(valueText(7500, true)).toBe("7,500 m");
    expect(metresText(1234)).toBe("1,234 m");
  });

  test("monthsReadAsMonthAndTwoDigitYear", () => {
    expect(monthYear(new Date(2026, 8, 14))).toBe("Sep 26");
  });

  test("distanceChartPadsBelowByTwoMinutesAndAboveByAQuarterOfTheRange", () => {
    expect(yDomain([420_000, 460_000], false)).toEqual([300_000, 470_000]);
    // A single result: 5 s above at least.
    expect(yDomain([420_000], false)).toEqual([300_000, 425_000]);
  });

  test("timedChartPadsAtLeastFourHundredMetresAboveAndHalfTheRangeWhenWider", () => {
    expect(yDomain([7000, 7400], true)).toEqual([6800, 7800]);
    expect(yDomain([7000, 8000], true)).toEqual([6750, 8500]);
    expect(yDomain([7000], true)).toEqual([6800, 7400]);
  });

  test("fiveGridLinesRunFromTopToBottom", () => {
    expect(gridValues([0, 400])).toEqual([400, 300, 200, 100, 0]);
  });
});
