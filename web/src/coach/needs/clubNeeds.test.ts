import { describe, expect, test } from "vitest";
import { at, practice, water } from "../rules/testFixtures";
import { item, report, use } from "../fleet/fleetFixtures";
import { damageNeeds } from "../fleet/fleetRules";
import type { FeeNeedLine } from "../payments/feeNeeds";
import type { RaceNeedLine } from "../races/raceModel";
import type { SafetyNeedLine } from "../safety/safetyRules";
import {
  cardNotes, categoriesOf, damageNeedsToLines, feeNeedsToLines, raceNeedsToLines, safetyCardNote, safetyNeedsToLines, safetyOutings,
} from "./clubNeeds";
import { needsDoing } from "./needsDoing";
import type { NeedLine } from "./needsYouRules";
import { answer, member, TODAY, weekData } from "./testData";

const fees: FeeNeedLine[] = [
  {
    key: "fee-overdue:f1", kind: "feeOverdue", feeId: "f1", title: "Membership 2026/27", count: 6, text: "6 people haven’t paid · was due Fri 11 Dec",
    action: "remind", actionLabel: "Remind the 6", to: "/payments/f1?show=owed", userIds: ["a", "b"], stamp: "2026-12-11|a,b",
  },
  {
    key: "fee-says-paid:f2", kind: "feeSaysPaid", feeId: "f2", title: "Norwich Head entry", count: 2, text: "2 say they’ve paid · check and confirm",
    action: "open", actionLabel: "Check payments", to: "/payments/f2?show=says_paid", userIds: ["c", "d"], stamp: "c,d",
  },
];

const race: RaceNeedLine = {
  key: "raceEntriesClosing:e1", kind: "raceEntriesClosing", eventId: "e1", name: "Head of the Cam", text: "Entries close Mon 11 Jan · W8+ and NM4+ not entered yet",
  stamp: "b1,b2", fixLabel: "Open entries", link: "/races/e1?tab=entries", day: "2027-01-16", boatIds: ["b1", "b2"], rowerIds: [],
};

describe("club lines", () => {
  test("feesBecomeLinesWithTheirOwnButtons", () => {
    const [overdue, says] = feeNeedsToLines(fees);
    expect(overdue).toMatchObject({ kind: "feeOverdue", name: "Membership 2026/27", badge: "£", fix: "remindFee", fixLabel: "Remind the 6", feeId: "f1", userIds: ["a", "b"] });
    expect(says).toMatchObject({ fix: "open", fixLabel: "Check payments", to: "/payments/f2?show=says_paid", stamp: "c,d" });
  });

  test("raceLinesOpenTheRacesEntries", () => {
    expect(raceNeedsToLines([race])[0]).toMatchObject({
      kind: "raceEntriesClosing", name: "Head of the Cam", badge: "R", fix: "open", fixLabel: "Open entries", to: "/races/e1?tab=entries", key: race.key,
    });
  });

  test("damageSaysWhoReportedItWhatAndWhenItIsCrewed", () => {
    const now = at(2026, 12, 16, 12);
    const items = [item("i1", "Wensum", { boatType: "8+" }), item("i2", "Blue blades", { kind: "oars", boatType: "8 + 1 spare" })];
    const reports = [report("r1", "i1", at(2026, 12, 15, 9), { reportedBy: "ann", what: "bow rigger loose" }), report("r2", "i2", at(2026, 12, 14), { resolution: "out", what: "x".repeat(80) })];
    const uses = [use("i1", at(2026, 12, 19, 7))];
    const lines = damageNeedsToLines(damageNeeds(items, reports, uses, now), items, reports, new Map([["ann", "Ann Ash"]]));
    expect(lines[0]).toMatchObject({ kind: "damage", name: "Wensum (8+)", badge: "!", fix: "open", fixLabel: "Open report", to: "/boats/fleet/i1" });
    expect(lines[0].text).toBe("Damage reported by Ann Ash · bow rigger loose · crewed for Sat 19 Dec");
    expect(lines[1].name).toBe("Blue blades");
    expect(lines[1].text.startsWith("Out of action · ")).toBe(true);
    expect(lines[1].text.endsWith("…")).toBe(true);
    expect(lines[0].stamp).not.toBe(lines[1].stamp);
  });

  test("safetyOutingsAreTheWeeksOutingsToComeWithWhoIsComing", () => {
    const outing = practice(at(2026, 12, 19, 7), { title: "UT2 paddle", activity: "water", squadIds: ["s1"] });
    const boated = practice(at(2026, 12, 17, 6, 30), { title: "Session" });
    const past = practice(at(2026, 12, 12, 7), { activity: "water" });
    const erg = practice(at(2026, 12, 18, 18), { title: "Erg", activity: "erg" });
    const data = weekData({
      members: [member("a", "Ann Ash", "F", "novice"), member("b", "Bea Bell", "F", "senior")],
      nextWeek: {
        practices: [outing, boated, erg],
        audiences: { [outing.id]: new Set(["a", "b", "coach"]), [boated.id]: new Set(["a"]) },
        responses: { [outing.id]: [answer(outing, "a", "going"), answer(outing, "b", "cant"), answer(outing, "coach", "going")] },
      },
      shownWeek: { practices: [past], audiences: {}, responses: {} },
      water: { sessions: [water(at(2026, 12, 17, 6, 30), { practiceId: boated.id })], boats: [] },
    });
    const found = safetyOutings(data, TODAY);
    expect(found.map((o) => o.title)).toEqual(["UT2 paddle", "Session"]);
    expect(found[0]).toMatchObject({ comingIds: ["a"], audienceIds: ["a", "b"], squadIds: ["s1"] });
    const category = categoriesOf(data);
    expect([category("a"), category("b"), category("nobody")]).toEqual(["novice", "senior", "novice"]);
  });

  test("safetyLinesSayTheDayOnTheCardAndNameWhoIsMissing", () => {
    const data = weekData({ members: [member("a", "Ann Ash"), member("b", "Bea Bell")] });
    const tests: SafetyNeedLine = {
      kind: "safetyTests", key: "safetyTests:p1", stamp: "a,b|", practiceId: "p1", title: "UT2 paddle", startsAt: at(2026, 12, 19, 7),
      rowerIds: ["a", "b"], noSwimTest: ["b", "a"], noCapsizeDrill: [], text: "2 rowers coming have no swim test", action: "See who",
    };
    const driver: SafetyNeedLine = { ...tests, kind: "launchDriver", key: "launchDriver:p2", practiceId: "p2", title: "Water", stamp: "none", rowerIds: [], noSwimTest: [], text: "No launch driver yet", action: "Pick a driver" };
    const [t, d] = safetyNeedsToLines([tests, driver], data, new Map([["p1", ["s1"]]]));
    expect(t).toMatchObject({ badge: "S", fixLabel: "See who", to: "/session/p1?tab=coming", aboutKind: "water", squadIds: ["s1"], cardNote: "2 with no swim test" });
    expect(t.facts).toEqual([{ label: "No swim test", value: "Ann Ash, Bea Bell", tone: "warn" }]);
    expect(d).toMatchObject({ fixLabel: "Pick a driver", to: "/session/p2", cardNote: "No launch driver", squadIds: [] });
    expect(safetyCardNote({ kind: "safetyTests", noSwimTest: [], noCapsizeDrill: ["a"] })).toBe("1 with no capsize drill");
    const notes = cardNotes([t, d, { ...d, key: "x", practiceId: "p1", cardNote: "No launch driver" }], (l) => l.key === "x");
    expect([...notes]).toEqual([["p1", "2 with no swim test"], ["p2", "No launch driver"]]);
  });

  test("clubLinesComeAfterBoatsInDraftOrderAndTickLikeTheRest", () => {
    const lines: NeedLine[] = [
      ...safetyNeedsToLines([{
        kind: "launchDriver", key: "launchDriver:p2", stamp: "none", practiceId: "p2", title: "Water", startsAt: at(2026, 12, 17, 6, 30),
        rowerIds: [], noSwimTest: [], noCapsizeDrill: [], text: "No launch driver yet", action: "Pick a driver",
      }], weekData(), new Map()),
      ...raceNeedsToLines([race]),
      ...feeNeedsToLines(fees),
      { kind: "notAnswered", rowerId: "a", key: "notAnswered:a", stamp: "0 of 1", text: "t", fix: "remind", name: "Ann", group: null, facts: [], week: { from: at(2026, 12, 14), name: "next week" } },
    ];
    const run = (done = new Map()) => needsDoing({ lines, view: null, pickedSquad: false, squadsOf: () => [], followUps: new Map(), done, myId: "me" });
    expect(run().open.map((g) => g.kind)).toEqual(["feeOverdue", "feeSaysPaid", "raceEntriesClosing", "launchDriver", "notAnswered"]);
    const ticked = run(new Map([["fee-says-paid:f2", { facts: "c,d", doneBy: "me" }]]));
    expect(ticked.done.map((g) => g.key)).toEqual(["fee-says-paid:f2|"]);
    // A new person saying they've paid brings it back.
    expect(run(new Map([["fee-says-paid:f2", { facts: "c", doneBy: "me" }]])).done).toEqual([]);
  });
});

