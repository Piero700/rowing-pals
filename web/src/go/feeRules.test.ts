import { describe, expect, it } from "vitest";
import {
  canAnswerSignup, canChangeOrder, canSayPaid, dueText, firstLine, isForMe, isOpen, orderProblem, orderToSend, orderTotal, placesText, statusText,
} from "./feeRules";
import { fee } from "./testFees";

const items = [
  { id: "aio", name: "AIO", pricePence: 4800, sizes: ["S", "M", "L"] },
  { id: "hat", name: "Hat", pricePence: 1200, sizes: [] },
];

describe("who a fee is for", () => {
  const me = { hasRow: false, named: false, isRower: true, mySquads: ["s1"] };
  it("theWholeClubIsEveryRower", () => {
    expect(isForMe({ audience: "club", squadIds: [] }, me)).toBe(true);
    expect(isForMe({ audience: "club", squadIds: [] }, { ...me, isRower: false })).toBe(false);
  });
  it("squadsAreOnlyTheirRowers", () => {
    expect(isForMe({ audience: "squads", squadIds: ["s1"] }, me)).toBe(true);
    expect(isForMe({ audience: "squads", squadIds: ["s2"] }, me)).toBe(false);
  });
  it("namedPeopleAndAnyoneWithARowAreIn", () => {
    expect(isForMe({ audience: "people", squadIds: [] }, me)).toBe(false);
    expect(isForMe({ audience: "people", squadIds: [] }, { ...me, named: true, isRower: false })).toBe(true);
    expect(isForMe({ audience: "squads", squadIds: [] }, { ...me, hasRow: true })).toBe(true);
  });
});

describe("fee words", () => {
  it("dueOrWasDue", () => {
    expect(dueText("2026-12-11", "2026-12-20")).toBe("Was due Fri 11 Dec");
    expect(dueText("2026-12-21", "2026-12-20")).toBe("Due Mon 21 Dec");
    expect(dueText(null, "2026-12-20")).toBeNull();
  });
  it("statusInTheFeeWords", () => {
    expect(statusText(fee())).toBe("Not paid");
    expect(statusText(fee({ mine: { status: "part_paid", duePence: 12000, paidPence: 6000, paidOn: null, saysPaidHow: null } }))).toBe("Part paid · £60 of £120");
    expect(statusText(fee({ mine: { status: "paid", duePence: 12000, paidPence: 12000, paidOn: "2026-12-11", saysPaidHow: null } }))).toBe("Paid · Fri 11 Dec");
    expect(statusText(fee({ mine: { status: "waived", duePence: 12000, paidPence: 0, paidOn: null, saysPaidHow: null } }))).toBe("Waived");
    expect(statusText(fee({ kind: "signup", mine: null }))).toBe("Not answered");
  });
  it("placesAndFirstLine", () => {
    expect(placesText(6)).toBe("6 places left");
    expect(placesText(1)).toBe("1 place left");
    expect(placesText(0)).toBe("No places left");
    expect(firstLine("\n  Bank transfer \nSecond")).toBe("Bank transfer");
    expect(firstLine("x".repeat(100), 10)).toBe(`${"x".repeat(9)}…`);
  });
});

describe("what the rower can do", () => {
  it("iHavePaidWhileSomethingIsOwed", () => {
    expect(canSayPaid(fee())).toBe(true);
    expect(canSayPaid(fee({ mine: { status: "says_paid", duePence: 12000, paidPence: 0, paidOn: null, saysPaidHow: null } }))).toBe(false);
    expect(canSayPaid(fee({ mine: { status: "part_paid", duePence: 12000, paidPence: 6000, paidOn: null, saysPaidHow: null } }))).toBe(true);
    expect(canSayPaid(fee({ mine: null }))).toBe(false);
  });
  it("signUpUntilTheDayAndBeforePaying", () => {
    const s = fee({ kind: "signup", signupBy: "2027-01-15", places: 20, mine: null });
    expect(isOpen(s, "2027-01-15")).toBe(true);
    expect(canAnswerSignup(s, "2027-01-15")).toBe(true);
    expect(canAnswerSignup(s, "2027-01-16")).toBe(false);
    expect(canAnswerSignup({ ...s, closed: true }, "2027-01-01")).toBe(false);
    expect(canAnswerSignup({ ...s, mine: { status: "part_paid", duePence: 18500, paidPence: 5000, paidOn: null, saysPaidHow: null } }, "2027-01-01")).toBe(false);
  });
  it("aKitOrderIsFixedOnceClosedOrPaid", () => {
    const k = fee({ kind: "pick", amountPence: null, signupBy: "2026-12-11", mine: null });
    expect(canChangeOrder(k, "2026-12-11")).toBe(true);
    expect(canChangeOrder(k, "2026-12-12")).toBe(false);
    expect(canChangeOrder({ ...k, mine: { status: "paid", duePence: 4800, paidPence: 4800, paidOn: null, saysPaidHow: null } }, "2026-12-01")).toBe(false);
  });
});

describe("kit orders", () => {
  it("totalsAndRefusesAMissingSize", () => {
    const lines = [{ itemId: "aio", size: "M", quantity: 1 }, { itemId: "hat", size: "", quantity: 2 }];
    expect(orderTotal(items, lines)).toBe(7200);
    expect(orderProblem(items, lines)).toBeNull();
    expect(orderProblem(items, [{ itemId: "aio", size: "", quantity: 1 }])).toBe("Choose a size for AIO.");
    expect(orderProblem(items, [{ itemId: "aio", size: "", quantity: 0 }])).toBeNull();
  });
  it("sendsOnlyLinesWithAQuantityMergingTheSameSize", () => {
    expect(orderToSend(items, [
      { itemId: "aio", size: "M", quantity: 1 },
      { itemId: "aio", size: "M", quantity: 2 },
      { itemId: "hat", size: "ignored", quantity: 1 },
      { itemId: "aio", size: "L", quantity: 0 },
    ])).toEqual([{ item_id: "aio", size: "M", quantity: 3 }, { item_id: "hat", size: "", quantity: 1 }]);
  });
});
