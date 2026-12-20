import { describe, expect, test } from "vitest";
import {
  DEFAULT_RULES, brStatus, categoryOf, contactStatus, emptyDetails, missesAny, missingOf, monthText, owedByPerson, penceText, remindText,
  rowSafety, rowerFeeStatus, safetyNeedLines, stillOwed, testStatus, type OutingForSafety, type SafetyDetails,
} from "./safetyRules";

const d = (id: string, over: Partial<SafetyDetails> = {}): SafetyDetails => ({ ...emptyDetails(id), ...over });

describe("what each rower needs", () => {
  test("noCategoryCountsAsNovice", () => {
    expect(categoryOf(null)).toBe("novice");
    expect(categoryOf("senior")).toBe("senior");
  });

  test("aNoviceNeedsNoBritishRowingNumberButASeniorDoes", () => {
    const blank = d("a");
    expect(missingOf(blank, DEFAULT_RULES.novice)).toEqual({ swim: true, capsize: true, contact: true, br: false });
    expect(missingOf(blank, DEFAULT_RULES.senior)).toEqual({ swim: true, capsize: true, contact: true, br: true });
    const done = d("a", { swimTestOn: "2026-09-01", capsizeDrillOn: "2026-09-01", emergencyName: "Mum", emergencyPhone: "0770", brNumber: "AB1" });
    expect(missesAny(missingOf(done, DEFAULT_RULES.senior))).toBe(false);
  });

  test("aContactNeedsANameAndANumber", () => {
    expect(missingOf(d("a", { emergencyName: "Mum" }), DEFAULT_RULES.novice).contact).toBe(true);
    expect(missingOf(d("a", { emergencyName: " ", emergencyPhone: "1" }), DEFAULT_RULES.novice).contact).toBe(true);
  });

  test("aRuleTurnedOffIsNotNeededYet", () => {
    const off = { ...DEFAULT_RULES.novice, needsSwimTest: false };
    expect(missingOf(d("a"), off).swim).toBe(false);
    expect(testStatus(null, false)).toEqual({ text: "Not needed yet", tone: "faint" });
  });

  test("theRowGivenToTheTableNeverHoldsMedicalNotes", () => {
    const row = rowSafety("a", "senior", new Map([["a", d("a", { medicalNotes: "Asthma", medicalUpdatedAt: new Date() })]]), DEFAULT_RULES);
    expect(row.details.medicalNotes).toBeNull();
    expect(row.details.medicalUpdatedAt).toBeNull();
    expect(row.category).toBe("senior");
    expect(rowSafety("x", null, new Map(), DEFAULT_RULES).missing.swim).toBe(true);
  });
});

describe("the words", () => {
  test("statuses", () => {
    expect(testStatus("2026-09-14", true)).toEqual({ text: "Sep 2026", tone: "plain" });
    expect(testStatus("2026-09-14", true, true)).toEqual({ text: "14 Sep 2026", tone: "plain" });
    expect(testStatus(null, true)).toEqual({ text: "Not done", tone: "warn" });
    expect(brStatus("AB123", true).text).toBe("AB123");
    expect(brStatus(null, true)).toEqual({ text: "Missing", tone: "warn" });
    expect(brStatus(null, false).text).toBe("Not needed yet");
    expect(contactStatus({ emergencyName: "Mum", emergencyPhone: "1" }, true)).toEqual({ text: "✓", tone: "ok" });
    expect(contactStatus({ emergencyName: null, emergencyPhone: null }, true).text).toBe("Missing");
    expect(monthText("2026-12-01")).toBe("Dec 2026");
  });

  test("money", () => {
    expect(penceText(12000)).toBe("£120");
    expect(penceText(4850)).toBe("£48.50");
    expect(penceText(150000)).toBe("£1,500");
    expect(penceText(5)).toBe("£0.05");
  });

  test("whatTheyOweLeavesOutPaidWaivedAndDeclined", () => {
    expect(stillOwed({ status: "owed", dueP: 12000, paidP: 0 })).toBe(12000);
    expect(stillOwed({ status: "part_paid", dueP: 12000, paidP: 5000 })).toBe(7000);
    expect(stillOwed({ status: "says_paid", dueP: 12000, paidP: 0 })).toBe(12000);
    expect(stillOwed({ status: "paid", dueP: 12000, paidP: 12000 })).toBe(0);
    expect(stillOwed({ status: "waived", dueP: 12000, paidP: 0 })).toBe(0);
    expect(owedByPerson([
      { userId: "a", status: "owed", dueP: 12000, paidP: 0 }, { userId: "a", status: "part_paid", dueP: 6000, paidP: 1000 },
      { userId: "b", status: "declined", dueP: 0, paidP: 0 },
    ])).toEqual(new Map([["a", 17000], ["b", 0]]));
  });

  test("aRowersFeesSayWhereTheyAre", () => {
    const f = { feeId: "f", title: "Membership", dueP: 12000, paidP: 0, dueOn: "2026-12-11" };
    expect(rowerFeeStatus({ ...f, status: "owed" }, "2026-12-20")).toEqual({ text: "£120 · was due 11 Dec", tone: "warn" });
    expect(rowerFeeStatus({ ...f, status: "owed" }, "2026-12-01")).toEqual({ text: "£120 · due 11 Dec", tone: "plain" });
    expect(rowerFeeStatus({ ...f, status: "paid", paidP: 4800 }, "2026-12-20")).toEqual({ text: "✓ Paid £48", tone: "ok" });
    expect(rowerFeeStatus({ ...f, status: "part_paid", paidP: 2000 }, "2026-12-20").text).toBe("£100 left · was due 11 Dec");
    expect(rowerFeeStatus({ ...f, status: "says_paid" }, "2026-12-20").text).toBe("Says they’ve paid · £120");
    expect(rowerFeeStatus({ ...f, status: "waived" }, "2026-12-20").text).toBe("Waived");
  });
});

describe("Remind", () => {
  const none = { swim: false, capsize: false, contact: false, br: false };

  test("asksForWhatTheyCanAddThemselvesAndSaysWhoToAskForTests", () => {
    expect(remindText([{ firstName: "Ben", missing: { ...none, contact: true } }, { firstName: "Dan", missing: { ...none, br: true } }]))
      .toBe("Hi Ben and Dan, can you add an emergency contact and your British Rowing number in Rowing Pals? rowingpals.com/go");
    expect(remindText([{ firstName: "Fay", missing: { ...none, swim: true, capsize: true } }]))
      .toBe("Hi Fay, you still need a swim test and a capsize drill before going on the water: ask your novice captain when the next one is.");
  });
});

describe("Needs doing lines", () => {
  const NOW = new Date(2026, 11, 18, 9);
  const outing = (over: Partial<OutingForSafety> = {}): OutingForSafety => ({
    id: "p1", title: "UT2 paddle", startsAt: new Date(2026, 11, 19, 7), launchDriverId: "kim", comingIds: [], audienceIds: [], ...over,
  });
  const details = new Map([
    ["ann", d("ann", { swimTestOn: "2026-09-01", capsizeDrillOn: "2026-09-01" })],
    ["ben", d("ben", { capsizeDrillOn: "2026-09-01" })],
  ]);
  const categoryOf = (id: string) => (id === "sam" ? "senior" as const : "novice" as const);
  const lines = (outings: OutingForSafety[], rules = DEFAULT_RULES) => safetyNeedLines({ outings, details, categoryOf, rules, now: NOW });

  test("rowersComingWithoutANeededTestAreCounted", () => {
    const [line] = lines([outing({ comingIds: ["ann", "ben", "dan"] })]);
    expect(line).toMatchObject({
      kind: "safetyTests", practiceId: "p1", rowerIds: ["ben", "dan"], noSwimTest: ["ben", "dan"], noCapsizeDrill: ["dan"],
      text: "2 rowers coming have no swim test, 1 no capsize drill", action: "See who",
    });
    expect(lines([outing({ comingIds: ["dan"] })])[0].text).toBe("1 rower coming has no swim test or capsize drill");
  });

  test("aRuleTurnedOffForTheirCategoryLeavesThemOut", () => {
    const rules = { ...DEFAULT_RULES, novice: { ...DEFAULT_RULES.novice, needsSwimTest: false, needsCapsizeDrill: false } };
    expect(lines([outing({ comingIds: ["ben", "dan"] })], rules)).toEqual([]);
  });

  test("anOutingWithNoLaunchDriverSaysSoUnlessNobodyItsForNeedsOne", () => {
    const [line] = lines([outing({ launchDriverId: null, audienceIds: ["ann"] })]);
    expect(line).toMatchObject({ kind: "launchDriver", text: "No launch driver yet", action: "Pick a driver", rowerIds: [] });
    const rules = { ...DEFAULT_RULES, novice: { ...DEFAULT_RULES.novice, needsLaunchDriver: false } };
    expect(lines([outing({ launchDriverId: null, audienceIds: ["ann"] })], rules)).toEqual([]);
    expect(lines([outing({ launchDriverId: null, audienceIds: ["ann", "sam"] })], rules)).toHaveLength(1);
  });

  test("onesAlreadyStartedAreLeftOutAndTheRestGoInDayOrder", () => {
    const later = outing({ id: "p2", startsAt: new Date(2026, 11, 20, 7), launchDriverId: null });
    const started = outing({ id: "p0", startsAt: new Date(2026, 11, 18, 7), launchDriverId: null });
    const soon = outing({ id: "p1", launchDriverId: null });
    expect(lines([later, started, soon]).map((l) => l.practiceId)).toEqual(["p1", "p2"]);
  });

  test("theStampChangesWhenWhoItIsAboutChanges", () => {
    const a = lines([outing({ comingIds: ["ben"] })])[0].stamp;
    const b = lines([outing({ comingIds: ["ben", "dan"] })])[0].stamp;
    expect(a).not.toBe(b);
    expect(lines([outing({ comingIds: ["ben"] })])[0].key).toBe("safetyTests:p1");
  });
});
