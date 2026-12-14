import { beforeEach, expect, it, vi } from "vitest";
import { hintsVisible } from "./hintStore";

const day = (n: number) => new Date(2026, 11, n, 9, 0);

beforeEach(() => localStorage.clear());

it("hintsStayVisibleThroughTheSeventhDistinctDay", () => {
  for (let n = 1; n <= 6; n++) expect(hintsVisible(day(n))).toBe(true);
  expect(hintsVisible(day(7))).toBe(true);
  expect(hintsVisible(day(8))).toBe(false);
  expect(hintsVisible(day(9))).toBe(false);
});

it("theSameDayTwiceCountsOnce", () => {
  for (let i = 0; i < 20; i++) expect(hintsVisible(day(1))).toBe(true);
  expect(JSON.parse(localStorage.getItem("rp.coach.hintDays") ?? "[]")).toEqual(["2026-12-01"]);
});

it("daysAreLocalCalendarDaysNotUtc", () => {
  hintsVisible(new Date(2026, 11, 3, 0, 30));
  hintsVisible(new Date(2026, 11, 3, 23, 30));
  expect(JSON.parse(localStorage.getItem("rp.coach.hintDays") ?? "[]")).toEqual(["2026-12-03"]);
});

it("aMalformedStoredValueIsTreatedAsEmpty", () => {
  localStorage.setItem("rp.coach.hintDays", "{not json");
  expect(hintsVisible(day(1))).toBe(true);
  localStorage.setItem("rp.coach.hintDays", JSON.stringify({ a: 1 }));
  expect(hintsVisible(day(2))).toBe(true);
  expect(JSON.parse(localStorage.getItem("rp.coach.hintDays") ?? "[]")).toEqual(["2026-12-02"]);
});

it("hintsShowAndNothingCrashesWhenStorageThrows", () => {
  const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("denied");
  });
  expect(hintsVisible(day(1))).toBe(true);
  spy.mockRestore();
});

it("nothingIsWrittenOnceMoreThanSevenDaysAreStored", () => {
  for (let n = 1; n <= 9; n++) hintsVisible(day(n));
  expect(JSON.parse(localStorage.getItem("rp.coach.hintDays") ?? "[]")).toHaveLength(8);
});
