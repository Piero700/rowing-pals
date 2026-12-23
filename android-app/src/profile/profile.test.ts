import { describe, expect, it } from "vitest";
import { STANDARD_TESTS } from "@/log/tests";
import { readyTerm, termTitle } from "@/wrapped/wrappedRules";
import { axisTop, bestTiles, compact, countPosted, personalBests, postedDays, rankOf, weeklyMetres } from "./profileRules";

const now = new Date(2026, 11, 23, 12); // a Wednesday
const total = (day: string, distance_m: number) => ({ day, distance_m, session_count: 1 });
const twoK = STANDARD_TESTS.find((test) => test.key === "2k")!;

describe("the profile's charts", () => {
  it("adds up Monday to Sunday", () => {
    const weeks = weeklyMetres([total("2026-12-21", 5000), total("2026-12-23", 2000), total("2026-12-20", 9000), total("2020-01-01", 1)], now);
    expect(weeks).toHaveLength(12);
    expect(weeks.slice(-2).map((week) => [week.start.getDate(), week.metres, week.isNow])).toEqual([[14, 9000, false], [21, 7000, true]]);
  });
  it("marks posted days, today and the days still to come", () => {
    const grid = postedDays([total("2026-12-23", 2000), total("2026-12-20", 0)], now);
    expect(countPosted(grid)).toBe(1);
    expect(grid[2][11]).toEqual({ posted: true, isToday: true, isAhead: false });
    expect(grid[3][11].isAhead).toBe(true);
  });
  it("rounds the axis up", () => {
    expect([axisTop([]), axisTop([1800]), axisTop([22_000]), axisTop([61_200])]).toEqual([1000, 2000, 25_000, 100_000]);
    expect([compact(950), compact(12_360)]).toEqual(["950", "12.4k"]);
  });
});

describe("personal bests", () => {
  const result = (id: string, time_ms: number, set_at: string) => ({ id, time_ms, set_at, distance_m: 2000, distance_key: "2k" });
  it("keeps only the results that beat the one before", () => {
    const points = personalBests(twoK, [result("c", 420_000, "2026-03-01"), result("a", 430_000, "2026-01-01"), result("b", 433_000, "2026-02-01")]);
    expect(points.map((point) => point.id)).toEqual(["a", "c"]);
  });
  it("shows the best of each test", () => {
    const tiles = bestTiles([{ distance_key: "30min", distance_m: 7900, time_ms: 1_800_000 }, { distance_key: "30min", distance_m: 8100, time_ms: 1_800_000 }, { distance_key: "club:x", distance_m: 1, time_ms: 1 }]);
    expect(tiles.filter((tile) => tile.value)).toMatchObject([{ test: { key: "30min" }, value: "8,100m" }]);
  });
  it("gives a tie the same place", () => {
    const times = new Map([["a", 420], ["b", 420], ["c", 430]]);
    expect([rankOf("b", times, false), rankOf("c", times, false), rankOf("z", times, false)]).toEqual([1, 3, null]);
  });
});

it("shows a term's Wrapped for three weeks after it ends", () => {
  const term = (ends_on: string) => ({ id: ends_on, name: "Michaelmas", starts_on: "2026-09-20", ends_on });
  expect(termTitle(term("2026-12-04"))).toBe("Michaelmas 2026");
  expect(readyTerm([term("2026-12-23")], now)).toBeNull();
  expect(readyTerm([term("2026-12-02"), term("2026-12-01")], now)?.id).toBe("2026-12-02");
});
