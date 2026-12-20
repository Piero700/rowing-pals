import { describe, expect, it } from "vitest";
import { placeCard } from "./tourPlacement";

const view = { width: 1200, height: 800 };
const card = { width: 320, height: 160 };

describe("placeCard", () => {
  it("nothingToPointAtSitsInTheMiddle", () => {
    expect(placeCard(null, card, view, 12, 12)).toEqual({ top: 320, left: 440, side: "middle" });
  });

  it("aSideBarItemGetsTheCardToItsRight", () => {
    const p = placeCard({ top: 100, left: 8, width: 180, height: 28 }, card, view, 12, 12);
    expect(p.side).toBe("right");
    expect(p.left).toBe(200);
    expect(p.top).toBe(34);
  });

  it("aWideSectionGetsTheCardBelowThenAbove", () => {
    expect(placeCard({ top: 100, left: 300, width: 800, height: 200 }, card, view, 12, 12)).toEqual({ top: 312, left: 300, side: "below" });
    expect(placeCard({ top: 500, left: 300, width: 800, height: 200 }, card, view, 12, 12)).toEqual({ top: 328, left: 300, side: "above" });
  });

  it("staysInsideTheWindow", () => {
    const phone = { width: 375, height: 700 };
    const p = placeCard({ top: 60, left: 200, width: 300, height: 44 }, { width: 351, height: 180 }, phone, 12, 12);
    expect(p.left).toBe(12);
    expect(p.left + 351).toBeLessThanOrEqual(375 - 12);
    const tall = placeCard({ top: 0, left: 0, width: 375, height: 700 }, { width: 351, height: 180 }, phone, 12, 12);
    expect(tall.top + 180).toBeLessThanOrEqual(700 - 12);
    expect(tall.top).toBeGreaterThanOrEqual(12);
  });
});
