import { expect, it } from "vitest";
import { kmText, metresText } from "./format";

it("distancesReadOneWay", () => {
  expect(metresText(2000)).toBe("2,000 m");
  expect(metresText(500)).toBe("500 m");
  expect(kmText(52000)).toMatch(/^52(\.0)? km$/);
});
