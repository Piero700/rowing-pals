import { describe, expect, it } from "vitest";
import { parsePounds, penceText, poundsInput } from "./money";

describe("money", () => {
  it("writesPoundsWithPenceOnlyWhenThereAreSome", () => {
    expect(penceText(12000)).toBe("£120");
    expect(penceText(6050)).toBe("£60.50");
    expect(penceText(114600)).toBe("£1,146");
    expect(penceText(5)).toBe("£0.05");
    expect(penceText(0)).toBe("£0");
  });

  it("readsWhatSomeoneTyped", () => {
    expect(parsePounds("185")).toBe(18500);
    expect(parsePounds("£185")).toBe(18500);
    expect(parsePounds("1,020.5")).toBe(102050);
    expect(parsePounds(" 60.50 ")).toBe(6050);
    expect(parsePounds("")).toBeNull();
    expect(parsePounds("12.345")).toBeNull();
    expect(parsePounds("ten")).toBeNull();
    expect(parsePounds("-5")).toBeNull();
  });

  it("givesAFieldItsValueBack", () => {
    expect(poundsInput(12000)).toBe("120");
    expect(poundsInput(6050)).toBe("60.50");
    expect(poundsInput(null)).toBe("");
  });
});
