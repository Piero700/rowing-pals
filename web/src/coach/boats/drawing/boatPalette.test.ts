import { describe, expect, it } from "vitest";
import { boatColourName, normalisedColour, SWATCHES } from "./boatPalette";

describe("BoatPalette", () => {
  it("colourUppercased", () => {
    expect(normalisedColour("#a1b2c3")).toBe("#A1B2C3");
    expect(normalisedColour("  #a1b2c3 ")).toBe("#A1B2C3");
  });

  it("badColourNull", () => {
    expect(normalisedColour("A1B2C3")).toBeNull();
    expect(normalisedColour("#12345")).toBeNull();
    expect(normalisedColour("#ZZZZZZ")).toBeNull();
    expect(normalisedColour("#1234567")).toBeNull();
    expect(normalisedColour("")).toBeNull();
    expect(normalisedColour(null)).toBeNull();
    expect(normalisedColour(undefined)).toBeNull();
  });

  it("namesTheSwatchesAndCallsTheRestCustom", () => {
    expect(boatColourName("#e5484d")).toBe("Red");
    expect(boatColourName("#123456")).toBe("Custom colour");
    expect(boatColourName(null)).toBeNull();
    expect(boatColourName("nonsense")).toBeNull();
  });

  it("theThirteenSwatchesAreDistinctCapitalHex", () => {
    expect(SWATCHES).toHaveLength(13);
    expect(new Set(SWATCHES.map((s) => s.hex)).size).toBe(13);
    for (const swatch of SWATCHES) expect(normalisedColour(swatch.hex)).toBe(swatch.hex);
  });
});
