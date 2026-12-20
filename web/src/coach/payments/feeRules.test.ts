import { describe, expect, it } from "vitest";
import {
  amountText, audienceIds, audienceText, canDeleteFee, closingTag, feeNotifySummary, feeSums, feesCsv, feeTouchesSquad, filterCount, isAllPaid,
  orderTable, orderText, orderedText, parseSizes, rowActions, sizesText, sortFees, sortMembers, whenText,
} from "./feeRules";
import { fee, member, person } from "./payFixtures";

const TODAY = "2026-12-18";

describe("a fee's sums", () => {
  const members = [
    member("a", { status: "paid", paidPence: 12000 }),
    member("b", { status: "says_paid" }),
    member("c", { status: "part_paid", paidPence: 6000 }),
    member("d"),
    member("e", { status: "waived" }),
    member("f", { status: "declined", duePence: 0 }),
  ];

  it("countsEveryoneOnItButNotThisTime", () => {
    const s = feeSums(members);
    expect(s.people).toBe(5);
    expect(s.settled).toBe(2);
    expect(s.toRemind).toBe(2);
    expect(s.saysPaid).toBe(1);
    // b and d owe all of it, c the half left.
    expect(s.owedPence).toBe(30000);
    // e is let off: neither due nor paid.
    expect(s.duePence).toBe(48000);
    expect(s.paidPence).toBe(18000);
  });

  it("countsEachChip", () => {
    expect(filterCount(members, "all")).toBe(5);
    expect(filterCount(members, "owed")).toBe(1);
    expect(filterCount(members, "waived")).toBe(1);
  });
});

describe("All paid", () => {
  it("isAGroupFeeWithNobodyLeftToPay", () => {
    expect(isAllPaid(fee({ members: [member("a", { status: "paid", paidPence: 12000 }), member("b", { status: "waived" })] }), TODAY)).toBe(true);
    expect(isAllPaid(fee({ members: [member("a", { status: "paid" }), member("b", { status: "says_paid" })] }), TODAY)).toBe(false);
  });

  it("isNeverAFeeNobodyIsOn", () => {
    expect(isAllPaid(fee({ members: [] }), TODAY)).toBe(false);
  });

  it("waitsForASignUpToClose", () => {
    const paid = [member("a", { status: "paid", paidPence: 12000 })];
    expect(isAllPaid(fee({ kind: "signup", signupBy: "2027-01-15", members: paid }), TODAY)).toBe(false);
    expect(isAllPaid(fee({ kind: "signup", signupBy: "2026-12-01", members: paid }), TODAY)).toBe(true);
    expect(isAllPaid(fee({ kind: "pick", signupBy: null, closedAt: "2026-12-11T10:00:00Z", members: paid }), TODAY)).toBe(true);
  });
});

describe("the words on a row", () => {
  it("saysWhenAndHow", () => {
    expect(whenText(member("a", { status: "says_paid", saysPaidAt: "2026-12-16T12:00:00Z" }), TODAY)).toBe("Wed 16 Dec");
    expect(whenText(member("a", { status: "paid", paidOn: "2026-10-06" }), TODAY)).toBe("Tue 6 Oct");
    expect(whenText(member("a", { remindedAt: "2026-12-14T09:00:00Z" }), TODAY)).toBe("Reminded Mon");
    expect(whenText(member("a", { remindedAt: "2026-12-01T09:00:00Z" }), TODAY)).toBe("Reminded Tue 1 Dec");
    expect(whenText(member("a", { remindedAt: "2026-12-18T09:00:00Z" }), TODAY)).toBe("Reminded today");
    expect(whenText(member("a"), TODAY)).toBe("");
  });

  it("showsPartPaidAsSoMuchOfTheWhole", () => {
    expect(amountText(member("a", { status: "part_paid", paidPence: 6000 }))).toBe("£60 of £120");
    expect(amountText(member("a"))).toBe("£120");
  });

  it("offersConfirmToSaysPaidAndMarkPaidToTheRest", () => {
    expect(rowActions(member("a", { status: "says_paid" }))).toEqual({ main: "confirm", menu: ["not_yet", "part_paid", "waived", "undo"] });
    expect(rowActions(member("a"))).toEqual({ main: "mark", menu: ["part_paid", "waived"] });
    expect(rowActions(member("a", { status: "paid" })).main).toBeNull();
    expect(rowActions(member("a", { status: "waived" }))).toEqual({ main: null, menu: ["undo"] });
  });

  it("putsWhatNeedsTheTreasurerFirst", () => {
    const names: Record<string, string> = { a: "Ann Ash", b: "Ben Burr", c: "Cal Cole", e: "Eve Elm" };
    const sorted = sortMembers([member("a", { status: "paid" }), member("c"), member("e", { status: "says_paid" }), member("b", { status: "says_paid" })], (id) => names[id]);
    expect(sorted.map((m) => m.userId)).toEqual(["b", "e", "c", "a"]);
  });
});

describe("tags and audience", () => {
  it("namesWhoItsFor", () => {
    const squads = [{ id: "s1", name: "Senior men", memberIds: [] }, { id: "s2", name: "Senior women", memberIds: [] }];
    expect(audienceText(fee(), squads)).toBe("Whole club");
    expect(audienceText(fee({ audience: "squads", squadIds: ["s1", "s2"] }), squads)).toBe("Senior men, Senior women");
    expect(audienceText(fee({ audience: "people", raceName: "Norwich Head" }), squads)).toBe("Norwich Head crews");
  });

  it("saysWhenASignUpOrKitOrderCloses", () => {
    expect(closingTag(fee({ kind: "signup", signupBy: "2027-01-15" }), TODAY)).toBe("Sign up by Fri 15 Jan 2027");
    expect(closingTag(fee({ kind: "pick", signupBy: "2026-12-20" }), TODAY)).toBe("Closes Sun 20 Dec");
    expect(closingTag(fee({ kind: "pick", signupBy: "2026-12-11" }), TODAY)).toBe("Closed Fri 11 Dec");
    expect(closingTag(fee(), TODAY)).toBeNull();
  });

  it("filtersBySquad", () => {
    const squad = { id: "s1", name: "Novices", memberIds: ["n1"] };
    expect(feeTouchesSquad(fee(), squad)).toBe(true);
    expect(feeTouchesSquad(fee({ audience: "squads", squadIds: ["s2"] }), squad)).toBe(false);
    expect(feeTouchesSquad(fee({ audience: "people", members: [member("n1")] }), squad)).toBe(true);
  });

  it("listsStillOwedBySoonestDue", () => {
    const later = fee({ id: "later", dueOn: "2027-01-10" });
    const none = fee({ id: "none", dueOn: null });
    const soon = fee({ id: "soon", dueOn: "2026-12-11" });
    expect(sortFees([later, none, soon], false).map((f) => f.id)).toEqual(["soon", "later", "none"]);
  });
});

describe("a kit order", () => {
  const kit = fee({
    kind: "pick", amountPence: null,
    items: [
      { id: "aio", name: "All-in-one (AIO)", pricePence: 4800, sizes: ["XS", "S", "M"], position: 0 },
      { id: "hood", name: "Club hoodie", pricePence: 3200, sizes: ["M", "L"], position: 1 },
      { id: "cap", name: "Cap", pricePence: 1000, sizes: [], position: 2 },
    ],
    orders: [
      { userId: "a", itemId: "aio", size: "M", quantity: 1 },
      { userId: "b", itemId: "aio", size: "M", quantity: 2 },
      { userId: "b", itemId: "hood", size: "L", quantity: 1 },
      { userId: "c", itemId: "cap", size: "", quantity: 1 },
    ],
  });

  it("addsUpEachItemBySize", () => {
    const t = orderTable(kit);
    expect(t.sizes).toEqual(["XS", "S", "M", "L", "One size"]);
    expect(t.rows[0].counts.get("M")).toBe(3);
    expect(t.rows[0].costPence).toBe(14400);
    expect(t.totals.total).toBe(5);
    expect(t.totals.costPence).toBe(14400 + 3200 + 1000);
  });

  it("copiesAsATableToPaste", () => {
    const lines = orderText(orderTable(kit)).split("\n");
    expect(lines[0]).toBe("Item\tPrice\tXS\tS\tM\tL\tOne size\tTotal\tCost");
    expect(lines[1]).toBe("All-in-one (AIO)\t£48\t0\t0\t3\t0\t0\t3\t£144");
    expect(lines[lines.length - 1]).toBe("Total\t\t0\t0\t3\t1\t1\t5\t£186");
  });

  it("saysWhatEachPersonOrdered", () => {
    expect(orderedText(kit, "b")).toBe("All-in-one (AIO) M × 2, Club hoodie L");
    expect(orderedText(kit, "c")).toBe("Cap");
  });

  it("writesSizesShort", () => {
    expect(sizesText(["XS", "S", "M", "L", "XL"])).toBe("XS–XL");
    expect(sizesText([])).toBe("One size");
    expect(parseSizes("XS, S,M / L, , S")).toEqual(["XS", "S", "M", "L"]);
  });
});

describe("the CSV", () => {
  it("hasEveryoneOnEveryFeeAndMarksFormulas", () => {
    const csv = feesCsv([fee({ title: "=Membership", members: [member("a", { status: "paid", paidPence: 12000, paidOn: "2026-10-06", method: "Bank transfer" })] })], () => "Ann Ash");
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    expect(lines[0]).toBe("Fee,Name,Status,Owed (£),Paid (£),Paid on,How,Said they’d paid on,How they said,Ordered");
    expect(lines[1]).toBe("'=Membership,Ann Ash,Paid,120.00,120.00,2026-10-06,Bank transfer,,,");
  });
});

describe("who is told about a new fee", () => {
  const people = [person("me", "Jo Treasurer"), person("a", "Ann", { squadIds: ["s1"] }), person("b", "Ben"), person("c", "Coach Cat", { isRower: false }), person("x", "Gone", { inClub: false })];
  const squads = [{ id: "s1", name: "Senior women", memberIds: ["a"] }];

  it("countsRowersOnlyAndNotTheAdmin", () => {
    expect(audienceIds(people, [], squads, "me").sort()).toEqual(["a", "b"]);
    expect(audienceIds(people, ["s1"], squads, "me")).toEqual(["a"]);
  });

  it("saysWhatTheAlertIs", () => {
    expect(feeNotifySummary({ isNew: true, kind: "signup", rowers: 18, squadNames: ["Senior men", "Senior women"], amountPence: 18500 }))
      .toBe("18 rowers (Senior men, Senior women) get an alert asking if they want a place");
    expect(feeNotifySummary({ isNew: true, kind: "group", rowers: 1, squadNames: [], amountPence: 12000 })).toBe("1 rower (whole club) gets an alert that they owe £120");
    expect(feeNotifySummary({ isNew: true, kind: "pick", rowers: 0, squadNames: [], amountPence: null })).toBe("No one is notified");
    // The admin making a group fee is on it too, without an alert: say so, or "2 rowers" reads as the fee's whole count.
    expect(feeNotifySummary({ isNew: true, kind: "group", rowers: 2, squadNames: [], amountPence: 100, includesMe: true }))
      .toBe("2 rowers (whole club) get an alert that they owe £1 · you’re on it too");
    expect(feeNotifySummary({ isNew: true, kind: "group", rowers: 0, squadNames: [], amountPence: 100, includesMe: true })).toBe("Only you are on it · no one is notified");
    expect(feeNotifySummary({ isNew: true, kind: "signup", rowers: 2, squadNames: [], amountPence: 100, includesMe: true }))
      .toBe("2 rowers (whole club) get an alert asking if they want a place");
    expect(feeNotifySummary({ isNew: false, kind: "group", rowers: 5, squadNames: [], amountPence: 13000, oldAmountPence: 12000 }))
      .toBe("Those who haven’t paid anything will owe £130 · no one is notified");
    expect(feeNotifySummary({ isNew: false, kind: "group", rowers: 5, squadNames: [], amountPence: 12000, oldAmountPence: 12000 })).toBe("No one is notified");
  });
});

describe("Delete fee", () => {
  it("isOnlyForAFeeWithNoMoneyRecorded", () => {
    expect(canDeleteFee(fee({ members: [member("a"), member("b", { status: "waived" }), member("c", { status: "declined" })] }))).toBe(true);
    for (const m of [member("a", { status: "paid", paidPence: 100 }), member("a", { status: "part_paid", paidPence: 50 }), member("a", { status: "says_paid" }),
      member("a", { status: "owed", paidPence: 1 })]) {
      expect(canDeleteFee(fee({ members: [m] }))).toBe(false);
    }
  });
});
