import { describe, expect, it } from "vitest";
import { at, practice, water } from "../rules/testFixtures";
import { unplannedOutings } from "./boatsModel";

describe("outings with no boats yet", () => {
  it("areComingOutingsThatAreNotCancelledAndHaveNoBoatsPlanned", () => {
    const free = practice(at(2026, 12, 16, 17), { id: "p1", activity: "water" });
    const planned = practice(at(2026, 12, 17, 17), { id: "p2", activity: "water" });
    const land = practice(at(2026, 12, 16, 7), { id: "p3", activity: "erg" });
    const off = practice(at(2026, 12, 18, 17), { id: "p4", activity: "water", cancelled: true });
    const sooner = practice(at(2026, 12, 15, 17), { id: "p5", activity: "water" });
    expect(unplannedOutings([free, planned, land, off, sooner], [water(at(2026, 12, 17, 17), { practiceId: "p2" })]).map((p) => p.id)).toEqual(["p5", "p1"]);
  });
});
