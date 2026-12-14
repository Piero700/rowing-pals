import { describe, expect, test } from "vitest";
import {
  filterLines, filterPractices, filterRowers, filterToParams, needsPrompt, paramsToFilter, resolveFilter, squadsInView, withFilterQuery, type CoachFilter,
} from "./coachFilter";

const links = new Map<string, string[]>([["s1", ["sam"]], ["s2", ["sam", "ann"]], ["s3", ["ann"]]]);
const all: CoachFilter = { coach: "all", squad: "all" };

describe("squadsInView", () => {
  test("allCoachesAndAllSquadsIsEverything", () => {
    expect(squadsInView(all, links, "sam")).toBeNull();
  });
  test("meGivesTheSquadsIAmLinkedTo", () => {
    expect(squadsInView({ coach: "me", squad: "all" }, links, "sam")).toEqual(new Set(["s1", "s2"]));
  });
  test("meWithNoSquadsLinkedIsEverything", () => {
    expect(squadsInView({ coach: "me", squad: "all" }, links, "zoe")).toBeNull();
    expect(squadsInView({ coach: "me", squad: "all" }, new Map(), "sam")).toBeNull();
  });
  test("aNamedCoachGivesThatCoachsSquads", () => {
    expect(squadsInView({ coach: "ann", squad: "all" }, links, "sam")).toEqual(new Set(["s2", "s3"]));
  });
  test("aChosenSquadNarrowsToThatSquadWhateverTheCoach", () => {
    expect(squadsInView({ coach: "all", squad: "s3" }, links, "sam")).toEqual(new Set(["s3"]));
    expect(squadsInView({ coach: "me", squad: "s2" }, links, "sam")).toEqual(new Set(["s2"]));
  });
});

describe("needsPrompt", () => {
  test("onlyWhenACoachIsPickedAndNoSquadHasCoaches", () => {
    expect(needsPrompt({ coach: "me", squad: "all" }, new Map())).toBe(true);
    expect(needsPrompt({ coach: "ann", squad: "all" }, new Map())).toBe(true);
    expect(needsPrompt(all, new Map())).toBe(false);
    expect(needsPrompt({ coach: "me", squad: "all" }, links)).toBe(false);
  });
});

describe("filtering", () => {
  const view = new Set(["s1"]);
  test("rowersKeepOnlyThoseInAViewedSquad", () => {
    const rows = [{ id: "a", squadIds: ["s1", "s9"] }, { id: "b", squadIds: ["s2"] }, { id: "c", squadIds: [] as string[] }];
    expect(filterRowers(rows, view).map((r) => r.id)).toEqual(["a"]);
    expect(filterRowers(rows, null)).toBe(rows);
  });
  test("wholeClubPracticesAreAlwaysKept", () => {
    const ps = [{ id: "p1", squadIds: [] as string[] }, { id: "p2", squadIds: ["s1"] }, { id: "p3", squadIds: ["s2"] }];
    expect(filterPractices(ps, view).map((p) => p.id)).toEqual(["p1", "p2"]);
  });
  test("boatLinesAreAlwaysKeptAndRowerLinesGoByTheirSquads", () => {
    const lines = [{ key: "boat", rowerId: undefined }, { key: "a", rowerId: "a" }, { key: "b", rowerId: "b" }];
    const squadsOf = (id: string) => (id === "a" ? ["s1"] : ["s2"]);
    expect(filterLines(lines, view, squadsOf).map((l) => l.key)).toEqual(["boat", "a"]);
    expect(filterLines(lines, null, squadsOf)).toBe(lines);
  });
});

describe("resolveFilter", () => {
  test("myOwnIdReadsAsMeAndAGoneCoachOrSquadReadsAsAll", () => {
    expect(resolveFilter({ coach: "sam", squad: "s1" }, ["ann"], ["s1"], true, "sam")).toEqual({ coach: "me", squad: "s1" });
    expect(resolveFilter({ coach: "gone", squad: "x" }, ["ann"], ["s1"], true, "sam")).toEqual(all);
    expect(resolveFilter({ coach: "gone", squad: "x" }, [], [], false, "sam")).toEqual({ coach: "gone", squad: "x" });
  });
});

describe("addressParams", () => {
  test("readsTheDefaultsAndWritesNothingForThem", () => {
    expect(paramsToFilter(new URLSearchParams(""))).toEqual(all);
    expect(filterToParams(new URLSearchParams("session=x&version=new"), all).toString()).toBe("session=x&version=new");
  });
  test("roundTripsAndKeepsTheOtherParams", () => {
    const next = filterToParams(new URLSearchParams("session=x"), { coach: "me", squad: "s1" });
    expect(next.toString()).toBe("session=x&coach=me&squad=s1");
    expect(paramsToFilter(next)).toEqual({ coach: "me", squad: "s1" });
  });
});

describe("withFilterQuery", () => {
  test("copiesTheFilterAndVersionOntoAPathAndLeavesTheRest", () => {
    expect(withFilterQuery("/rowers/r1", "?coach=me&squad=s1&session=x&version=new")).toBe("/rowers/r1?coach=me&squad=s1&version=new");
  });
  test("leavesAPathAloneWithNothingToCopyAndMergesWithItsOwnQuery", () => {
    expect(withFilterQuery("/rowers", "?session=x")).toBe("/rowers");
    expect(withFilterQuery("/calendar/practice/p?day=2026-12-04", "?squad=s1")).toBe("/calendar/practice/p?day=2026-12-04&squad=s1");
  });
});
