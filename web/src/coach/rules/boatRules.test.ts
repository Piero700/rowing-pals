// Port of Rowing PalsTests/BoatRulesTests.swift (same test names). boatColoursAreKeptAsCapitalHex runs against
// the web's BoatPalette port (boats/drawing/boatPalette.ts); its `hex(Color)` line has the browser colour input's
// "#rrggbb" as the web's equivalent, so it is `normalisedColour`.
import { describe, expect, it } from "vitest";
import type { RowingSide } from "./calendarTypes";
import { ROWING_SIDE_LABELS } from "./calendarTypes";
import { BOAT_TYPES, boatSetup, crewSize, isCoxed, isSculling, label } from "./boatType";
import * as BoatRules from "./boatRules";
import { boatColourName, normalisedColour, SWATCHES } from "../boats/drawing/boatPalette";

const sidesOf = (n: number, setup: ReturnType<typeof boatSetup>) =>
  Array.from({ length: n }, (_, i) => BoatRules.side(i + 1, setup));

describe("BoatRules", () => {
  it("aStrokeRiggedFourAlternatesFromStroke", () => {
    const four = boatSetup("4-", "stroke");
    expect(sidesOf(4, four)).toEqual(["bow", "stroke", "bow", "stroke"]);
    expect(BoatRules.standardSides("4-", "stroke")).toBe("BSBS");
  });

  it("bowRiggingSwapsEverySide", () => {
    expect(sidesOf(4, boatSetup("4-", "bow"))).toEqual(["stroke", "bow", "stroke", "bow"]);
    const eight = boatSetup("8+", "stroke");
    expect(BoatRules.side(8, eight)).toBe("stroke");
    expect(BoatRules.side(1, eight)).toBe("bow");
  });

  it("scullsAndTheCoxHaveNoSide", () => {
    expect(BoatRules.side(1, boatSetup("2x", "stroke"))).toBeNull();
    expect(BoatRules.side(0, boatSetup("8+", "stroke"))).toBeNull();
  });

  it("seatsRunBowToStrokeThenCox", () => {
    expect(BoatRules.seats("4-")).toEqual([1, 2, 3, 4]);
    expect(BoatRules.seats("4+")).toEqual([1, 2, 3, 4, 0]);
    expect(crewSize("8+")).toBe(9);
    expect(label("2-")).toBe("2−");
  });

  it("aCoxedQuadIsFourScullersAndACox", () => {
    const quad = "4x+" as const;
    expect(label(quad)).toBe("4x+");
    expect(isSculling(quad) && isCoxed(quad)).toBe(true);
    expect(crewSize(quad)).toBe(5);
    expect(BoatRules.seats(quad)).toEqual([1, 2, 3, 4, 0]);
    expect(BoatRules.side(2, boatSetup(quad, "stroke"))).toBeNull();
    expect(BoatRules.seatName(0, quad)).toBe("Cox");
    expect(BOAT_TYPES.map(label)).toEqual(["1x", "2x", "2−", "4−", "4+", "4x", "4x+", "8+"]);
  });

  it("seatsHaveTheirNames", () => {
    expect(BoatRules.seatName(1, "4-")).toBe("Bow");
    expect(BoatRules.seatName(4, "4-")).toBe("Stroke");
    expect(BoatRules.seatName(0, "8+")).toBe("Cox");
    expect(BoatRules.seatMark(3, "8+")).toBe("3");
    expect(BoatRules.seatPhrase(4, "4-")).toBe("You’re at stroke in");
    expect(BoatRules.seatPhrase(2, "4-")).toBe("You’re in seat 2 in");
    expect(BoatRules.seatPhrase(0, "4+")).toBe("You’re coxing");
  });

  it("aRowerOnTheirOtherSideIsNoted", () => {
    expect(BoatRules.offSideNote("stroke", "bow")).toBe("Usually stroke side");
    expect(BoatRules.offSideNote("both", "bow")).toBeNull();
    expect(BoatRules.offSideNote("bow", "bow")).toBeNull();
    expect(BoatRules.fits("both", "stroke")).toBe(true);
    expect(BoatRules.fits("bow", "stroke")).toBe(false);
  });

  it("aCoxSuitsTheCoxSeatAndIsTaggedElsewhere", () => {
    // Decision 78: coxes are Fits for the cox seat, everyone else isn't.
    expect(BoatRules.suits("cox", 0, null)).toBe(true);
    expect(BoatRules.suits("both", 0, null)).toBe(false);
    expect(BoatRules.suits("cox", 2, "stroke")).toBe(false);
    expect(BoatRules.suits("stroke", 2, "stroke")).toBe(true);
    // Sculling seats have no side, so nobody's marked.
    expect(BoatRules.suits("both", 2, null)).toBe(false);
    // A cox placed in a rowing seat carries a Cox tag, never "Usually cox".
    expect(BoatRules.seatNote("cox", 3, "bow")).toBe("Cox");
    expect(BoatRules.seatNote("cox", 3, null)).toBe("Cox");
    expect(BoatRules.seatNote("cox", 0, null)).toBeNull();
    expect(BoatRules.offSideNote("cox", "bow")).toBeNull();
    expect(BoatRules.seatNote("stroke", 3, "bow")).toBe("Usually stroke side");
    const all: RowingSide[] = ["stroke", "bow", "both", "cox"];
    expect(all.map((s) => ROWING_SIDE_LABELS[s])).toEqual(["Stroke side", "Bow side", "Both", "Cox"]);
  });

  it("theCrewLineGoesStrokeToBowThenCox", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const names = new Map(ids.map((id, i) => [id, ["Marcus Reilly", "Joe Fenwick", "Tom Ashworth", "Piero Ciobanu", "Kate Simmons"][i]]));
    const seats = [
      { seat: 1, userId: "a" }, { seat: 2, userId: "b" }, { seat: 3, userId: "c" },
      { seat: 4, userId: "d" }, { seat: 0, userId: "e" },
    ];
    expect(BoatRules.crewLine(seats, names)).toBe("Piero, Tom, Joe, Marcus · cox Kate");
  });

  it("aSavedBoatIsCheckedAgainstWhoCanGo", () => {
    const names = new Map([["lucy", "Lucy Grant"], ["tom", "Tom Ashworth"]]);
    const boat = { seats: [{ seat: 1, userId: "lucy" }, { seat: 2, userId: "tom" }] };
    const none = new Map<string, string>();
    expect(BoatRules.savedBoatCheck(boat, names, new Set(["lucy", "tom"]), new Set(), none).text).toBe("All 2 available");
    expect(BoatRules.savedBoatCheck(boat, names, new Set(["tom"]), new Set(["lucy"]), none).text).toBe(
      "Lucy can’t make it: swap them after adding",
    );
    expect(BoatRules.savedBoatCheck(boat, names, new Set(["lucy", "tom"]), new Set(), new Map([["tom", "M1 four"]])).text).toBe(
      "Tom is already in M1 four",
    );
  });

  it("changingTheBoatTypeEmptiesSeatsItNoLongerHas", () => {
    const seats = [{ seat: 1, userId: "a" }, { seat: 4, userId: "b" }, { seat: 0, userId: "c" }];
    expect(BoatRules.seatsFittingInto(seats, "2-").map((s) => s.seat)).toEqual([1]);
    expect(BoatRules.seatsFittingInto(seats, "4+").map((s) => s.seat)).toEqual([1, 4, 0]);
  });

  // MARK: Custom rigging (decision 74) and boats on their side (decision 88)

  it("aBucketFourHasTheMiddlePairOnOneSide", () => {
    // Bow first: bow and stroke on stroke side, 2 and 3 on bow side.
    const bucket = boatSetup("4-", "custom", "SBBS");
    expect(sidesOf(4, bucket)).toEqual(["stroke", "bow", "bow", "stroke"]);
  });

  it("flippingAnOarMakesTheRiggingCustom", () => {
    const four = boatSetup("4-", "stroke");
    const flipped = BoatRules.flipping(1, four);
    expect(flipped.rigging).toBe("custom");
    expect(flipped.sides).toBe("SSBS");
    expect(BoatRules.flipping(1, flipped).sides).toBe("BSBS");
    // A sculling boat has no sides to flip.
    expect(BoatRules.flipping(1, boatSetup("2x", "stroke"))).toEqual(boatSetup("2x", "stroke"));
  });

  it("onlyCustomRiggingKeepsSides", () => {
    expect(boatSetup("4-", "stroke", "SBBS").sides).toBeNull();
    expect(boatSetup("4-", "custom", "SBBS").sides).toBe("SBBS");
  });

  it("aBoatOnItsSideReadsCoxThenStrokeToBow", () => {
    expect(BoatRules.seatsSternToBow("4+")).toEqual([0, 4, 3, 2, 1]);
    expect(BoatRules.seatsSternToBow("2x")).toEqual([2, 1]);
    expect(BoatRules.role(0, "4+")).toBe("Cox");
    expect(BoatRules.role(4, "4+")).toBe("Stroke");
    expect(BoatRules.role(1, "4+")).toBe("Bow");
    expect(BoatRules.role(2, "4+")).toBeNull();
    expect(BoatRules.role(1, "1x")).toBeNull();
    expect(BoatRules.riggingLine(boatSetup("4x", "stroke"))).toBe("Sculls");
    expect(BoatRules.riggingLine(boatSetup("4-", "custom", "SBBS"))).toBe("Custom");
  });

  // Not in the Swift test file: the helpers the Swift tests leave to the app.
  it("firstNameFallsBackToAQuestionMark", () => {
    expect(BoatRules.firstName("Piero Ciobanu")).toBe("Piero");
    expect(BoatRules.firstName(undefined)).toBe("?");
    expect(BoatRules.firstName("")).toBe("");
    // Spacing is the shared firstName's (rules/names.ts), the same in every place a first name is shown.
    expect(BoatRules.firstName("  Nina  Bergström")).toBe("Nina");
  });

  it("feedBoatsShowsTodaysUnfinishedThenTomorrows", () => {
    const at = (d: number, h: number) => new Date(2026, 11, d, h);
    const boat = (name: string, start: Date, end: Date) => ({ name, startsAt: start, endsAt: end });
    const items = [
      boat("done", at(14, 6), at(14, 8)),
      boat("evening", at(14, 18), at(14, 19)),
      boat("tomorrow", at(15, 7), at(15, 9)),
      boat("later", at(17, 7), at(17, 9)),
    ];
    const names = (now: Date) => BoatRules.feedBoats(items, (b) => b, now).map((b) => b.name);
    expect(names(at(14, 12))).toEqual(["evening"]);
    expect(names(at(14, 20))).toEqual(["tomorrow"]);
  });

  it("savedBoatCheckWithNoAnswersCountsTheCrew", () => {
    const boat = { seats: [{ seat: 1, userId: "a" }, { seat: 2, userId: "b" }] };
    expect(BoatRules.savedBoatCheck(boat, new Map(), null, new Set(), new Map()).text).toBe("2 in the crew");
    expect(BoatRules.savedBoatCheck(boat, new Map([["b", "Bea Lowe"]]), new Set(["a"]), new Set(), new Map()).text).toBe(
      "Bea hasn’t said they can make it",
    );
  });

  it("boatColoursAreKeptAsCapitalHex", () => {
    expect(normalisedColour("#e5484d")).toBe("#E5484D");
    expect(normalisedColour("E5484D")).toBeNull();
    expect(normalisedColour("#12345")).toBeNull();
    expect(normalisedColour(null)).toBeNull();
    expect(boatColourName("#e5484d")).toBe("Red");
    expect(boatColourName("#123456")).toBe("Custom colour");
    expect(normalisedColour("#ZZZZZZ")).toBeNull();
    // BoatPalette.hex(Color(hex: 0x30A46C)): the colour input hands over lower-case hex, kept as capitals.
    expect(normalisedColour("#30a46c")).toBe("#30A46C");
    expect(new Set(SWATCHES.map((swatch) => swatch.hex)).size).toBe(SWATCHES.length);
  });
});
