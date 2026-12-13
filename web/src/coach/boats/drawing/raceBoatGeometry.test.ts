// Expected numbers are worked out by hand from RaceBoatGeometry.swift (see the Task 2.4 report), not from this code.
import { describe, expect, it } from "vitest";
import { raceBoatGeometry, raceBoatHeight, tagRows, tagRowsFor } from "./raceBoatGeometry";
import { raceBoatLayout } from "./raceBoatLayout";
import type { BoatType } from "../../rules/boatType";

const near = (actual: number, expected: number) => expect(actual).toBeCloseTo(expected, 3);
const seatsOf = (type: BoatType, ppm: number) => Object.fromEntries(raceBoatGeometry(type, ppm).seats);

describe("RaceBoatGeometry", () => {
  it("aSingleAt22PointsPerMetre", () => {
    const g = raceBoatGeometry("1x", 22);
    near(g.length, 180.4);
    near(g.halfBeam, 5.236);
    near(g.pinOffset, 17.6);
    near(g.centreY, 60.5158);
    near(g.boatWidth, 208.4);
    near(raceBoatHeight(g, 0), 115.0315);
    near(raceBoatHeight(g, 1), 143.0315);
    near(seatsOf("1x", 22)[1] ?? NaN, 88.5884);
    expect(g.seats.size).toBe(1);
  });

  it("aSingleAt34PointsPerMetre", () => {
    const g = raceBoatGeometry("1x", 34);
    near(g.length, 278.8);
    near(g.halfBeam, 8.092);
    near(g.pinOffset, 27.2);
    near(g.centreY, 86.9789);
    near(g.boatWidth, 306.8);
    near(raceBoatHeight(g, 0), 167.9578);
    near(seatsOf("1x", 34)[1] ?? NaN, 136.9093);
  });

  it("aCoxedFourAt22PointsPerMetre", () => {
    const g = raceBoatGeometry("4+", 22);
    near(g.length, 301.4);
    near(g.halfBeam, 8.976);
    near(g.pinOffset, 17.6);
    near(g.centreY, 69.3488);
    near(g.boatWidth, 329.4);
    near(raceBoatHeight(g, 0), 132.6977);
    near(raceBoatHeight(g, 3), 208.6977);
    const seats = seatsOf("4+", 22);
    near(seats[0] ?? NaN, 63.25);
    near(seats[1] ?? NaN, 201.85);
    near(seats[2] ?? NaN, 169.95);
    near(seats[3] ?? NaN, 138.05);
    near(seats[4] ?? NaN, 106.15);
  });

  it("aCoxedFourAt34PointsPerMetre", () => {
    const g = raceBoatGeometry("4+", 34);
    near(g.length, 465.8);
    near(g.halfBeam, 13.872);
    near(g.pinOffset, 27.2);
    near(g.centreY, 100.63);
    near(g.boatWidth, 493.8);
    near(raceBoatHeight(g, 0), 195.2601);
    near(raceBoatHeight(g, 3), 271.2601);
    const seats = seatsOf("4+", 34);
    near(seats[0] ?? NaN, 97.75);
    near(seats[1] ?? NaN, 311.95);
    near(seats[4] ?? NaN, 164.05);
  });

  it("anEightAt22PointsPerMetre", () => {
    const g = raceBoatGeometry("8+", 22);
    near(g.length, 389.4);
    near(g.halfBeam, 10.846);
    near(g.pinOffset, 17.846);
    near(g.centreY, 69.5948);
    near(g.boatWidth, 417.4);
    near(raceBoatHeight(g, 0), 133.1897);
    near(raceBoatHeight(g, 3), 209.1897);
    const seats = seatsOf("8+", 22);
    near(seats[0] ?? NaN, 51.15);
    near(seats[1] ?? NaN, 301.95);
    near(seats[8] ?? NaN, 94.05);
    near((seats[1] ?? 0) - (seats[2] ?? 0), 29.7);
  });

  it("anEightAt34PointsPerMetre", () => {
    const g = raceBoatGeometry("8+", 34);
    near(g.length, 601.8);
    near(g.halfBeam, 16.762);
    near(g.pinOffset, 27.2);
    near(g.centreY, 100.63);
    near(g.boatWidth, 629.8);
    near(raceBoatHeight(g, 0), 195.2601);
    const seats = seatsOf("8+", 34);
    near(seats[0] ?? NaN, 79.05);
    near(seats[1] ?? NaN, 466.65);
    near(seats[8] ?? NaN, 145.35);
  });

  it("theCrewSitsInTheMiddle", () => {
    // Both ends of a coxed boat are the same length (the cox's end is the stern part).
    const g = raceBoatGeometry("8+", 22);
    expect(g.seats.get(0)).toBeLessThan(g.seats.get(8) ?? 0);
    near(g.cockpit.low, (g.seats.get(8) ?? 0) - 1.05 * 22);
    near(g.cockpit.high, (g.seats.get(1) ?? 0) + 0.45 * 22);
    near(g.breakwaterTip, g.cockpit.high + 0.3 * 22);
  });

  it("everyBoatIsOneScaleSoAnEightIsLongerThanAFour", () => {
    const lengths = (["1x", "2x", "4-", "4+", "8+"] as const).map((t) => raceBoatGeometry(t).length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });

  it("tagRowsFollowTheCrew", () => {
    expect([tagRows(1), tagRows(2), tagRows(4), tagRows(5), tagRows(9)]).toEqual([1, 2, 2, 3, 3]);
    expect(tagRowsFor("8+")).toBe(3);
    expect(tagRowsFor("4+")).toBe(3);
    expect(tagRowsFor("4-")).toBe(2);
    expect(tagRowsFor("1x")).toBe(1);
  });
});

describe("raceBoatLayout", () => {
  it("aSinglesOwnTagIsLeftOut", () => {
    const mine = raceBoatLayout({ type: "1x", highlightSeat: 1 });
    const theirs = raceBoatLayout({ type: "1x", highlightSeat: null });
    near(mine.height, 115.0315);
    near(theirs.height, 143.0315);
    expect(mine.showsTags).toBe(false);
  });

  it("theBoatSitsInTheMiddleOfWiderWater", () => {
    const layout = raceBoatLayout({ type: "4-", minWidth: 800 });
    expect(layout.width).toBe(800);
    near(layout.stern, (800 - layout.geometry.length) / 2);
    expect(raceBoatLayout({ type: "8+", minWidth: 100 }).width).toBeCloseTo(417.4, 3);
  });

  it("crewingDrawsLargerWithoutTags", () => {
    const layout = raceBoatLayout({ type: "8+", crewing: true });
    near(layout.geometry.ppm, 34);
    expect(layout.showsTags).toBe(false);
    near(layout.height, 195.2601);
  });

  it("buttonsAlternateBetweenTwoRowsAndASingleHasOne", () => {
    const eight = raceBoatLayout({ type: "8+", crewing: true });
    expect(eight.crewButtonRows).toBe(2);
    expect(eight.seatsSternToBow).toEqual([0, 8, 7, 6, 5, 4, 3, 2, 1]);
    near(eight.crewButtonTop(0), eight.height + 8);
    near(eight.crewButtonTop(8), eight.height + 8 + 66);
    near(eight.crewButtonTop(7), eight.height + 8);
    const single = raceBoatLayout({ type: "1x", crewing: true });
    expect(single.crewButtonRows).toBe(1);
    expect(single.crewButtonWidth).toBe(84);
  });

  it("buttonWidthIsTheClosestSharedRowGapLessTheGap", () => {
    // Seats two apart in the stern-to-bow order share a row: 2 x 1.35 m x 34 = 91.8 pt apart, less the 8 pt gap.
    near(raceBoatLayout({ type: "8+", crewing: true }).crewButtonWidth, 83.8);
  });
});
