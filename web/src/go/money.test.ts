import { expect, it } from "vitest";
import { poundsText } from "./money";

it("writesPenceAsPounds", () => {
  expect(poundsText(12000)).toBe("£120");
  expect(poundsText(1250)).toBe("£12.50");
  expect(poundsText(5)).toBe("£0.05");
  expect(poundsText(125000)).toBe("£1,250");
  expect(poundsText(0)).toBe("£0");
});
