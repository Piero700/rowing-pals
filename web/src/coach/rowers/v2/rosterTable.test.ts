import { describe, expect, test } from "vitest";
import { DEFAULT_RULES, emptyDetails, rowSafety, type SafetyDetails } from "../../safety/safetyRules";
import {
  COLUMN_NAMES, ROSTER_COLUMNS, SAFETY_COLUMNS, availableColumns, categoryOptions, headingOf, inCategory, owesText, rosterCsv, sortRoster, type RosterRow,
} from "./rosterTable";

const BEFORE_SAFETY = availableColumns({ safety: false, owes: false });
/** A row's safety from what they've filled in. */
const safe = (id: string, category: string, over: Partial<SafetyDetails> = {}) =>
  rowSafety(id, category, new Map([[id, { ...emptyDetails(id), ...over, medicalNotes: "never shown" }]]), DEFAULT_RULES);

function row(id: string, name: string, over: Partial<RosterRow> = {}): RosterRow {
  return {
    id, name, firstName: name, group: "seniorMen", side: "stroke", isCox: false, squadIds: [], hasErgPosts: true,
    twoKMs: 420_000, twoKText: "7:00", twoKRange: "±4s", twoKIsTest: false, line: [], improved: -0.5,
    attendance: { attended: 4, set: 5 }, volumeM: 40_000, history: [], answered: { answered: 2, of: 2 }, ...over,
  };
}
const ids = (rows: RosterRow[]) => rows.map((r) => r.id);

describe("sortRoster", () => {
  const order = (rows: RosterRow[], by: Parameters<typeof sortRoster>[1]) => [ids(sortRoster(rows, by, "asc")), ids(sortRoster(rows, by, "desc"))];

  test("everyColumnSortsBothWaysWithMissingValuesLast", () => {
    expect(order([row("b", "Ben"), row("a", "Ann"), row("c", "Cal")], "name")).toEqual([["a", "b", "c"], ["c", "b", "a"]]);
    expect(order([row("a", "Ann", { side: null }), row("b", "Ben", { side: "stroke" }), row("c", "Cal", { side: "bow" })], "side")).toEqual([["c", "b", "a"], ["b", "c", "a"]]);
    expect(order([row("a", "Ann", { twoKMs: null }), row("b", "Ben", { twoKMs: 430_000 }), row("c", "Cal", { twoKMs: 410_000 })], "twoK")).toEqual([["c", "b", "a"], ["b", "c", "a"]]);
    expect(order([row("a", "Ann", { improved: null }), row("b", "Ben", { improved: 0.4 }), row("c", "Cal", { improved: -0.8 })], "trend")).toEqual([["c", "b", "a"], ["b", "c", "a"]]);
    expect(order([row("a", "Ann", { attendance: { attended: 0, set: 0 } }), row("b", "Ben", { attendance: { attended: 1, set: 2 } }), row("c", "Cal", { attendance: { attended: 9, set: 10 } })], "attended"))
      .toEqual([["b", "c", "a"], ["c", "b", "a"]]);
    expect(order([row("a", "Ann", { volumeM: 0, hasErgPosts: false }), row("b", "Ben", { volumeM: 20_000 }), row("c", "Cal", { volumeM: 50_000 })], "ergKm")).toEqual([["b", "c", "a"], ["c", "b", "a"]]);
    expect(order([row("a", "Ann", { answered: null }), row("b", "Ben"), row("c", "Cal", { answered: { answered: 1, of: 3 } })], "answered")).toEqual([["c", "b", "a"], ["b", "c", "a"]]);
  });

  test("tiesGoByNameInBothDirectionsIgnoringCase", () => {
    expect(order([row("b", "ben"), row("a", "Ann"), row("c", "Cal")], "ergKm")).toEqual([["a", "b", "c"], ["a", "b", "c"]]);
  });

  test("sortingDoesNotChangeTheRowsGiven", () => {
    const rows = [row("b", "Ben"), row("a", "Ann")];
    sortRoster(rows, "name", "asc");
    expect(ids(rows)).toEqual(["b", "a"]);
  });
});

test("everyHeadingOverAPeriodNamesIt", () => {
  expect(ROSTER_COLUMNS.map((c) => headingOf(c, "this term"))).toEqual([
    "Rower", "Side", "2k now", "2k · 8 wks", "2k trend · this term (s/500m)", "Attended · this term", "Erg km · this term", "Answered · next week",
    "British Rowing no.", "Swim test", "Capsize drill", "Emergency contact", "Owes",
  ]);
});

describe("safety columns", () => {
  test("theyAreThereOnlyOnceTheDatabaseHasThemAndOwesOnlyForAdmins", () => {
    expect(BEFORE_SAFETY).not.toContain("swimTest");
    expect(availableColumns({ safety: true, owes: false })).toEqual(ROSTER_COLUMNS.filter((c) => c !== "owes"));
    expect(availableColumns({ safety: true, owes: true })).toEqual(ROSTER_COLUMNS);
    expect(SAFETY_COLUMNS.every((c) => ROSTER_COLUMNS.includes(c))).toBe(true);
  });

  test("theyWriteWhatTheTableSaysAndNeverMedicalNotesOrTheContactsNumber", () => {
    const ann = row("a", "Ann", { safety: safe("a", "senior", { brNumber: "AB123", swimTestOn: "2026-09-14", emergencyName: "Mum", emergencyPhone: "07700 900123" }), owesP: 12000 });
    const ben = row("b", "Ben", { safety: safe("b", "novice"), owesP: 0 });
    const [head, a, b] = rosterCsv([ann, ben], ["name", ...SAFETY_COLUMNS], "4 wks", []).replace("﻿", "").trimEnd().split("\r\n");
    expect(head).toBe("Rower,Category,British Rowing no.,Swim test,Capsize drill,Emergency contact,Owes (£)");
    expect(a).toBe("Ann,Senior men,AB123,2026-09-14,Not done,Added,120.00");
    expect(b).toBe("Ben,Senior men,Not needed yet,Not done,Not done,Missing,0.00");
    expect(`${a}${b}`).not.toMatch(/never shown|07700|Mum/);
  });

  test("theySortWithWhoNeedsChasingFirst", () => {
    const rows = [
      row("a", "Ann", { safety: safe("a", "senior", { emergencyName: "M", emergencyPhone: "1", swimTestOn: "2026-10-01" }), owesP: 0 }),
      row("b", "Ben", { safety: safe("b", "senior", { swimTestOn: "2026-09-01" }), owesP: 6000 }),
      row("c", "Cal", { safety: null, owesP: 12000 }),
    ];
    expect(ids(sortRoster(rows, "contact", "asc"))).toEqual(["b", "a", "c"]);
    expect(ids(sortRoster(rows, "swimTest", "asc"))).toEqual(["b", "a", "c"]);
    expect(ids(sortRoster(rows, "owes", "desc"))).toEqual(["c", "b", "a"]);
    expect(owesText(4850)).toBe("£48.50");
    expect(owesText(0)).toBeNull();
  });
});

test("categoriesAreTheOnesWithSomebodyInAndCoxesAreOneOfThem", () => {
  const rows = [row("a", "Ann", { group: "noviceWomen" }), row("b", "Ben", { isCox: true }), row("c", "Cal", { group: "notSet" })];
  expect(categoryOptions(rows).map((o) => o.name)).toEqual(["All", "Senior men", "Novice women", "Coxes", "Not set"]);
  expect(ids(inCategory(rows, "cox"))).toEqual(["b"]);
  expect(ids(inCategory(rows, "noviceWomen"))).toEqual(["a"]);
  expect(ids(inCategory(rows, "all"))).toEqual(["a", "b", "c"]);
});

describe("rosterCsv", () => {
  const days = [new Date(2026, 8, 30), new Date(2026, 9, 7)];
  const lines = (rows: RosterRow[], columns: readonly (typeof ROSTER_COLUMNS)[number][] = BEFORE_SAFETY) => rosterCsv(rows, columns, "4 wks", days).replace("﻿", "").trimEnd().split("\r\n");

  test("itHoldsWhatTheTableShowsWithAColumnForEachFigure", () => {
    const [head, ann, ben] = lines([
      row("a", "Ann", { improved: -1, line: [{ day: days[1], seconds: 420.4 }] }),
      row("b", "Ben", { isCox: true, side: "cox", twoKMs: null, twoKText: null, twoKRange: null, improved: null, hasErgPosts: false, volumeM: 0, attendance: { attended: 0, set: 0 }, answered: null }),
    ]);
    expect(head).toBe("Rower,Category,Side,2k now,2k now ± (s),2k now is from,2k 30 Sep,2k 7 Oct,2k trend · 4 wks (s/500m),Attended · 4 wks,Out of · 4 wks,Attended % · 4 wks,Erg km · 4 wks,Answered · next week,Asked · next week");
    expect(ann).toBe("Ann,Senior men,Stroke side,7:00.0,4,Prediction,,7:00.0,-1,4,5,80,40.0,2,2");
    expect(ben).toBe("Ben,Senior men,Cox,,,,,,,,,,,,");
  });

  test("aHiddenColumnIsLeftOutAndTheOrderIsTheTables", () => {
    expect(lines([row("b", "Ben"), row("a", "Ann")], ["name", "ergKm"])).toEqual(["Rower,Category,Erg km · 4 wks", "Ben,Senior men,40.0", "Ann,Senior men,40.0"]);
  });

  test("aNameWithACommaIsQuotedAndOneThatWouldRunAsAFormulaIsText", () => {
    expect(lines([row("a", 'Ann "A", Archer'), row("b", "=HYPERLINK(1)")], ["name"]).slice(1)).toEqual(['"Ann ""A"", Archer",Senior men', "'=HYPERLINK(1),Senior men"]);
  });

  test("itStartsWithTheMarkThatMakesExcelReadNamesRight", () => {
    expect(rosterCsv([], ["name"], "4 wks", days).charCodeAt(0)).toBe(0xfeff);
  });
});

test("theColumnsMenuNamesEachColumnOnce", () => {
  expect(new Set(Object.values(COLUMN_NAMES)).size).toBe(ROSTER_COLUMNS.length);
});
