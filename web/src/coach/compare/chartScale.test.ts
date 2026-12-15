import { describe, expect, it } from "vitest";
import { clock, datedDays, spread, timeGrid } from "./chartScale";

describe("chartScale", () => {
  it("gridlinesAreRoundTimesHoldingEveryPoint", () => {
    expect(timeGrid([421, 436]).map(clock)).toEqual(["7:00", "7:05", "7:10", "7:15", "7:20"]);
    for (const times of [[421, 436], [388, 470], [421.4, 421.6], [300, 1500], [420]]) {
      const grid = timeGrid(times);
      expect(grid[0]).toBeLessThanOrEqual(Math.min(...times));
      expect(grid[grid.length - 1]).toBeGreaterThanOrEqual(Math.max(...times));
      expect(grid.length).toBeGreaterThanOrEqual(2);
      expect(grid.length).toBeLessThanOrEqual(7);
    }
  });

  it("theLastDayIsAlwaysDatedAndAtLeastFourAre", () => {
    expect(datedDays(5, 800)).toEqual([0, 1, 2, 3, 4]);
    const narrow = datedDays(13, 230);
    expect(narrow).toEqual([0, 4, 8, 12]);
    expect(datedDays(5, 100)).toHaveLength(5);
    expect(datedDays(1, 800)).toEqual([0]);
    expect(datedDays(2, 100)).toEqual([0, 1]);
  });

  it("namesNeverTouchNorLeaveTheChart", () => {
    const ys = [...spread([{ id: "a", y: 95 }, { id: "b", y: 96 }, { id: "c", y: 98 }], 16, 10, 100).values()];
    expect(ys).toEqual([68, 84, 100]);
    expect([...spread([{ id: "a", y: 2 }], 16, 10, 100).values()]).toEqual([10]);
  });
});
