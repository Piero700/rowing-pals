import { expect, test } from "vitest";
import { ago, postedDay } from "./dates";
import { duration, metres, pace } from "./format";
import { streakDays } from "./streak";

test("numbers are written as on the iPhone", () => {
  expect(duration(422_400)).toBe("7:02.4");
  expect(duration(3_900_000)).toBe("1:05:00");
  expect(metres(12_345)).toBe("12,345m");
  expect(pace(105_600, "split")).toBe("1:45.6");
  expect(pace(105_600, "watts")).toBe("297W");
  expect(pace(null, "split")).toBe("—");
});

test("times ago are short, and announcements name the day", () => {
  const now = new Date(2026, 11, 23, 9, 0);
  expect(ago(new Date(2026, 11, 23, 8, 57), now)).toBe("3 min");
  expect(ago(new Date(2026, 11, 22, 8, 0), now)).toBe("yesterday");
  expect(ago(new Date(2026, 11, 18, 9, 0), now)).toBe("5d");
  expect(postedDay(new Date(2026, 11, 20), now)).toBe("Sun");
});

test("a streak survives two rest days in a week, not three", () => {
  const today = new Date(2026, 11, 23); // a Wednesday
  expect(streakDays(new Set(["2026-12-22", "2026-12-21"]), today)).toBe(2);
  expect(streakDays(new Set(["2026-12-16"]), today)).toBe(0);
  expect(streakDays(new Set(["2026-12-23", "2026-12-20", "2026-12-17", "2026-12-16"]), today)).toBe(4);
});
