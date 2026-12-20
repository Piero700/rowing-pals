import { describe, expect, it } from "vitest";
import type { MySafety } from "./safetyService";
import { fee } from "./testFees";
import { buildToDo } from "./todo";

const safety = (change: Partial<MySafety> = {}): MySafety => ({
  emergencyName: "Mum", emergencyPhone: "07700 900000", emergencyRelation: "Mother", medicalNotes: "", medicalUpdatedAt: null,
  brNumber: "AB1234", swimTestOn: "2026-10-01", capsizeDrillOn: null, carDriver: false, ...change,
});
const rules = { needsSwimTest: true, needsCapsizeDrill: true, needsContact: true, needsBrToRace: true };
const base = { fees: [], safety: safety(), rules, category: "novice" as const, racing: false, today: "2026-12-20" };

describe("the To do card", () => {
  it("feesOwedComeFirstWithTheAmountLeftAndHowToPay", () => {
    const items = buildToDo({ ...base, fees: [fee()] });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "owe", amount: "£120", overdue: true, line: "Was due Fri 11 Dec · Bank transfer, reference your name + SUBS" });
  });
  it("partPaidShowsWhatIsLeft", () => {
    const items = buildToDo({ ...base, fees: [fee({ mine: { status: "part_paid", duePence: 12000, paidPence: 2000, paidOn: null, saysPaidHow: null } })] });
    expect(items[0]).toMatchObject({ amount: "£100 left" });
  });
  it("leavesOutWhatIsSettledOrNotTheirs", () => {
    const settled = (status: "paid" | "waived" | "says_paid" | "declined") => fee({ mine: { status, duePence: 12000, paidPence: 0, paidOn: null, saysPaidHow: null } });
    expect(buildToDo({ ...base, fees: [settled("paid"), settled("waived"), settled("says_paid"), settled("declined"), fee({ forMe: false })] })).toEqual([]);
  });
  it("signUpsShowPlacesLeftAndAreFullWhenNoneAre", () => {
    const camp = fee({ id: "camp", title: "Training camp", kind: "signup", amountPence: 18500, signupBy: "2027-01-15", places: 20, taken: 14, mine: null });
    expect(buildToDo({ ...base, fees: [camp] })[0]).toMatchObject({ kind: "signup", amount: "£185", line: "Sign up by Fri 15 Jan · 6 places left", full: false });
    expect(buildToDo({ ...base, fees: [{ ...camp, taken: 20 }] })[0]).toMatchObject({ full: true, line: "Sign up by Fri 15 Jan · No places left" });
    expect(buildToDo({ ...base, fees: [{ ...camp, signupBy: "2026-12-19" }] })).toEqual([]);
  });
  it("openKitOrdersNotYetOrdered", () => {
    const kit = fee({ id: "kit", kind: "pick", amountPence: null, signupBy: "2026-12-24", mine: null });
    expect(buildToDo({ ...base, fees: [kit] })[0]).toMatchObject({ kind: "order", line: "Closes Thu 24 Dec" });
  });
  it("missingSafetyDetailsAsTheClubRulesAsk", () => {
    const missing = safety({ emergencyPhone: "", brNumber: "", swimTestOn: null });
    expect(buildToDo({ ...base, safety: missing }).map((t) => t.kind)).toEqual(["contact", "swim"]);
    expect(buildToDo({ ...base, safety: missing, racing: true }).map((t) => t.kind)).toEqual(["contact", "br", "swim"]);
    expect(buildToDo({ ...base, safety: missing, rules: { ...rules, needsContact: false, needsSwimTest: false } })).toEqual([]);
    expect(buildToDo({ ...base, safety: missing, rules: null })).toEqual([]);
  });
});
