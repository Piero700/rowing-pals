import { describe, expect, test } from "vitest";
import { ROSTER_HEADINGS, sortRoster, type RosterColumn, type RosterRow } from "./rosterTable";

function row(id: string, name: string, over: Partial<RosterRow> = {}): RosterRow {
  return {
    id, name, group: "seniorMen", side: "stroke", cox: false, predicted2kMs: 420_000, changeSeconds: -0.5,
    attendance: { attended: 4, set: 5 }, ergM: 40_000, hasErgPosts: true, answered: { answered: 2, of: 2 }, ...over,
  };
}
const ids = (rows: RosterRow[]) => rows.map((r) => r.id);

describe("sortRoster", () => {
  test("nameSortsBothWays", () => {
    const rows = [row("b", "Ben"), row("a", "Ann"), row("c", "Cal")];
    expect(ids(sortRoster(rows, "name", "asc"))).toEqual(["a", "b", "c"]);
    expect(ids(sortRoster(rows, "name", "desc"))).toEqual(["c", "b", "a"]);
  });

  test("groupSortsInTheGroupOrderBothWaysWithNotSetLast", () => {
    const rows = [row("n", "Nia", { group: "noviceWomen" }), row("s", "Sam", { group: "seniorMen" }), row("x", "Xan", { group: "notSet" })];
    expect(ids(sortRoster(rows, "group", "asc"))).toEqual(["s", "n", "x"]);
    expect(ids(sortRoster(rows, "group", "desc"))).toEqual(["n", "s", "x"]);
  });

  test("sideSortsBothWaysWithNoSideLast", () => {
    const rows = [row("a", "Ann", { side: null }), row("b", "Ben", { side: "stroke" }), row("c", "Cal", { side: "bow" })];
    expect(ids(sortRoster(rows, "side", "asc"))).toEqual(["c", "b", "a"]);
    expect(ids(sortRoster(rows, "side", "desc"))).toEqual(["b", "c", "a"]);
  });

  test("predicted2kSortsBothWaysWithNoPredictionLast", () => {
    const rows = [row("a", "Ann", { predicted2kMs: null }), row("b", "Ben", { predicted2kMs: 430_000 }), row("c", "Cal", { predicted2kMs: 410_000 })];
    expect(ids(sortRoster(rows, "predicted2k", "asc"))).toEqual(["c", "b", "a"]);
    expect(ids(sortRoster(rows, "predicted2k", "desc"))).toEqual(["b", "c", "a"]);
  });

  test("changeSortsBothWaysWithNoChangeLast", () => {
    const rows = [row("a", "Ann", { changeSeconds: null }), row("b", "Ben", { changeSeconds: 0.4 }), row("c", "Cal", { changeSeconds: -0.8 })];
    expect(ids(sortRoster(rows, "change", "asc"))).toEqual(["c", "b", "a"]);
    expect(ids(sortRoster(rows, "change", "desc"))).toEqual(["b", "c", "a"]);
  });

  test("attendanceSortsByShareBothWaysWithNothingSetLast", () => {
    const rows = [
      row("a", "Ann", { attendance: { attended: 0, set: 0 } }),
      row("b", "Ben", { attendance: { attended: 1, set: 2 } }),
      row("c", "Cal", { attendance: { attended: 9, set: 10 } }),
    ];
    expect(ids(sortRoster(rows, "attendance", "asc"))).toEqual(["b", "c", "a"]);
    expect(ids(sortRoster(rows, "attendance", "desc"))).toEqual(["c", "b", "a"]);
  });

  test("ergKmSortsBothWaysWithNoErgPostsLast", () => {
    const rows = [row("a", "Ann", { ergM: 0, hasErgPosts: false }), row("b", "Ben", { ergM: 20_000 }), row("c", "Cal", { ergM: 50_000 })];
    expect(ids(sortRoster(rows, "ergKm", "asc"))).toEqual(["b", "c", "a"]);
    expect(ids(sortRoster(rows, "ergKm", "desc"))).toEqual(["c", "b", "a"]);
  });

  test("answeredSortsNoBeforeYesAndNotAskedLast", () => {
    const rows = [row("a", "Ann", { answered: null }), row("b", "Ben", { answered: { answered: 2, of: 2 } }), row("c", "Cal", { answered: { answered: 1, of: 3 } })];
    expect(ids(sortRoster(rows, "answered", "asc"))).toEqual(["c", "b", "a"]);
    expect(ids(sortRoster(rows, "answered", "desc"))).toEqual(["b", "c", "a"]);
  });

  test("tiesGoByNameInBothDirections", () => {
    const rows = [row("b", "Ben", { ergM: 10_000 }), row("a", "Ann", { ergM: 10_000 }), row("c", "Cal", { ergM: 10_000 })];
    expect(ids(sortRoster(rows, "ergKm", "asc"))).toEqual(["a", "b", "c"]);
    expect(ids(sortRoster(rows, "ergKm", "desc"))).toEqual(["a", "b", "c"]);
  });

  test("namesAndTiesIgnoreCase", () => {
    const rows = [row("b", "ben"), row("a", "Ann"), row("c", "Cal", { ergM: 5 }), row("d", "ANN", { ergM: 5 })];
    expect(ids(sortRoster(rows, "name", "asc"))).toEqual(["a", "d", "b", "c"]);
    expect(ids(sortRoster(rows.filter((r) => r.ergM === 5), "ergKm", "asc"))).toEqual(["d", "c"]);
  });

  test("sortingDoesNotChangeTheRowsGiven", () => {
    const rows = [row("b", "Ben"), row("a", "Ann")];
    sortRoster(rows, "name", "asc");
    expect(ids(rows)).toEqual(["b", "a"]);
  });
});

test("headingsAreTheEightWithUnitsAndPeriods", () => {
  const columns: RosterColumn[] = ["name", "group", "side", "predicted2k", "change", "attendance", "ergKm", "answered"];
  expect(columns.map((c) => ROSTER_HEADINGS[c])).toEqual([
    "Rower", "Category", "Side", "Predicted 2k", "2k trend · 4 wks (s/500m)", "Attendance · 4 wks", "Erg km · 4 wks", "Answered next week",
  ]);
});
