import { expect, it } from "vitest";
import { startOfDay } from "./dates";

it("startOfDayIsLocalMidnightOfThatDay", () => {
  const d = startOfDay(new Date(2026, 9, 25, 23, 59, 30, 500));
  expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()]).toEqual([2026, 9, 25, 0, 0, 0, 0]);
});
