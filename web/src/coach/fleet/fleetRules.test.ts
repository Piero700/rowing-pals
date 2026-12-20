import { describe, expect, it } from "vitest";
import { at } from "../rules/testFixtures";
import {
  boatChoices, conditionText, damageNeeds, matchesType, nextUsedText, ordered, outFlag, reportedLine, shortWhat, typeOptions, usesByItem,
} from "./fleetRules";
import { item, report, use } from "./fleetFixtures";

const NOW = at(2026, 12, 17, 9);

describe("fleetRules", () => {
  it("conditionWordsAndTones", () => {
    expect(conditionText(item("a", "Yare"))).toEqual({ text: "OK", tone: "ok" });
    expect(conditionText(item("a", "Wensum", { condition: "attention" }))).toEqual({ text: "Damage reported", tone: "bad" });
    expect(conditionText(item("a", "Chet", { condition: "out" }))).toEqual({ text: "Out of action", tone: "bad" });
    // Oars say what's wrong.
    expect(conditionText(item("o", "Sculls · white", { kind: "oars", condition: "attention", conditionNote: "1 blade cracked" }))).toEqual({ text: "1 blade cracked", tone: "warn" });
  });

  it("boatsFirstThenOarsInTheClubsOrder", () => {
    const list = [item("o", "Sweep oars", { kind: "oars", position: 0 }), item("b2", "Yare", { position: 2 }), item("b1", "Wensum", { position: 1 })];
    expect(ordered(list).map((i) => i.id)).toEqual(["b1", "b2", "o"]);
  });

  it("nextUsedIsTheSoonestOutingOrADash", () => {
    const uses = usesByItem([use("a", at(2027, 1, 23, 8)), use("a", at(2026, 12, 19, 8))]);
    expect(nextUsedText(item("a", "Wensum"), uses)).toBe("Sat 19 Dec");
    expect(nextUsedText(item("b", "Ant"), uses)).toBe("–");
    expect(nextUsedText(item("a", "Wensum", { condition: "out" }), uses)).toBe("–");
    expect(nextUsedText(item("o", "Oars", { kind: "oars" }), uses)).toBe("");
  });

  it("typeFilterListsTheClubsTypesAndOars", () => {
    const list = [item("a", "A", { boatType: "8+" }), item("b", "B", { boatType: "4x" }), item("c", "C", { boatType: "8+" }), item("o", "O", { kind: "oars", boatType: "8 + 1 spare" })];
    expect(typeOptions(list).map((o) => o.name)).toEqual(["All", "4x", "8+", "Oars"]);
    expect(list.filter((i) => matchesType(i, "type:8+")).map((i) => i.id)).toEqual(["a", "c"]);
    expect(list.filter((i) => matchesType(i, "oars")).map((i) => i.id)).toEqual(["o"]);
  });

  it("shortWhatIsTheFirstSentence", () => {
    expect(shortWhat("Bow rigger loose. A bolt is missing.")).toBe("Bow rigger loose");
    expect(shortWhat("x".repeat(60))).toHaveLength(40);
  });

  it("reportedLineSaysWhoWhenAndAfterWhat", () => {
    const r = report("r", "a", at(2026, 12, 17, 8, 12), { practiceId: "pr-1" });
    expect(reportedLine(r, new Map([["u-ann", "Ann Ash"]]), new Map([["pr-1", "Water outing"]]))).toBe("Reported by Ann Ash · Thu 17 Dec, 08:12, after Water outing");
    expect(reportedLine({ ...r, reportedBy: null, practiceId: null }, new Map(), new Map())).toBe("Reported by a former member · Thu 17 Dec, 08:12");
  });

  it("crewingListsTheCrewsTypeFirstAndCantPickOutOfAction", () => {
    const list = [item("a", "Ant", { boatType: "1x" }), item("w", "Wensum"), item("c", "Chet", { boatType: "4x", condition: "out" }), item("o", "Oars", { kind: "oars" })];
    const choices = boatChoices(list, "8+");
    expect(choices.map((c) => c.text)).toEqual(["Wensum · 8+", "Ant · 1x", "Chet · 4x · Out of action"]);
    expect(choices.find((c) => c.id === "c")?.disabled).toBe(true);
    expect(boatChoices(list, "4x")[0].id).toBe("c");
  });

  it("aCrewInABoatOutOfActionIsFlagged", () => {
    const list = [item("w", "Wensum"), item("c", "Chet", { condition: "out" })];
    expect(outFlag("c", list)).toBe("Chet is out of action");
    expect(outFlag("w", list)).toBeNull();
    expect(outFlag(null, list)).toBeNull();
    expect(outFlag("c", null)).toBeNull();
  });

  it("damageNeedsAreOneLinePerBoatCrewedSoonestFirst", () => {
    const items = [item("w", "Wensum", { condition: "attention" }), item("c", "Chet", { condition: "out" }), item("s", "Sculls", { kind: "oars", condition: "attention" })];
    const reports = [
      report("r1", "w", at(2026, 12, 16, 8)), report("r2", "w", at(2026, 12, 17, 8)),
      report("r3", "c", at(2026, 12, 1, 8), { resolution: "out" }), report("r4", "s", at(2026, 12, 10, 8)),
    ];
    const uses = [use("w", at(2026, 12, 19, 8)), use("c", at(2027, 1, 23, 8))];
    const lines = damageNeeds(items, reports, uses, NOW);
    expect(lines.map((l) => l.text)).toEqual(["Wensum: damage reported, crewed for Sat 19 Dec", "Chet: out of action, crewed for Sat 23 Jan", "Sculls: damage reported"]);
    expect(lines[0]).toMatchObject({ reportId: "r2", crewedSoon: true, out: false, link: "/boats/fleet/w" });
    expect(lines[1]).toMatchObject({ out: true, crewedSoon: false });
    expect(lines[2].nextUse).toBeNull();
  });
});
