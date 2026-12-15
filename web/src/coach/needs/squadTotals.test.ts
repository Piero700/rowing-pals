import { expect, test } from "vitest";
import { squadAttendance } from "./squadTotals";
import { mark, pastFour, TODAY, weekData } from "./testData";

test("attendanceIsOverTheRowersInViewOnly", () => {
  const past = pastFour();
  const data = weekData({ practices: past, marks: [...past.map((p) => mark(p, "ben", "present")), ...past.map((p) => mark(p, "amy", "absent"))] });
  expect(squadAttendance(data, new Set(["ben"]), TODAY)).toMatchObject({ attended: 4, counted: 4 });
  expect(squadAttendance(data, new Set(["ben", "amy"]), TODAY)).toMatchObject({ attended: 4, counted: 8 });
});
