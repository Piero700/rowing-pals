import { describe, expect, it } from "vitest";
import {
  clubTotal, contributors, daysLeft, day, eventBoard, groups, eventStatus, accepts, ergEventProblem, isOpenForPosting, listGroups, pieceLabel, problem, splitMs, squadRows, status, targetRows,
  type Challenge, type ChallengeKind, type ChallengeStanding, type ErgEvent, type ErgEventResult,
} from "./challengeRules";
import { progress } from "./challengeText";
import { at } from "./testFixtures";

const challenge = (kind: ChallengeKind = "target", o: Partial<Challenge> = {}): Challenge => ({
  id: "c-1", clubId: "club-1", kind, title: "Test", targetM: 100_000, squadIds: [], startsOn: "2026-11-01", endsOn: "2026-11-30", ...o,
});
const standing = (userId: string, displayName: string, metres: number, squadIds: string[] = []): ChallengeStanding => ({ userId, displayName, metres, squadIds });
const when = (text: string, hour = 9) => {
  const [y, m, d] = text.split("-").map(Number);
  return at(y, m, d, hour);
};

describe("ChallengeRulesTests", () => {
  it("aChallengeIsOnFromItsFirstDayToItsLast", () => {
    const november = challenge();
    expect(status(november, "2026-10-31")).toBe("upcoming");
    expect(status(november, "2026-11-01")).toBe("running");
    expect(status(november, "2026-11-30")).toBe("running");
    expect(status(november, "2026-12-01")).toBe("finished");
  });

  it("daysLeftCountTodayAndStopAtTheEnd", () => {
    const november = challenge();
    expect(daysLeft(november, when("2026-11-01"))).toBe(30);
    expect(daysLeft(november, when("2026-11-28"))).toBe(3);
    expect(daysLeft(november, when("2026-11-30", 23))).toBe(1);
    expect(daysLeft(november, when("2026-12-02"))).toBe(0);
    // Before it starts: its whole length.
    expect(daysLeft(november, when("2026-10-20"))).toBe(30);
    expect(day(when("2026-11-05"))).toBe("2026-11-05");
  });

  it("daysLeftAcrossTheClocksChangingStillCountsWholeDays", () => {
    // The clocks go back on 25 Oct 2026: a 25-hour day must not make a day more or less.
    const october = challenge("target", { startsOn: "2026-10-24", endsOn: "2026-10-27" });
    expect(daysLeft(october, when("2026-10-24"))).toBe(4);
    expect(daysLeft(october, when("2026-10-26"))).toBe(2);
  });

  it("aPersonalTargetRanksEveryoneAndTicksThoseDone", () => {
    const rows = [standing("u-sam", "Sam", 40_000), standing("u-ella", "Ella", 120_000), standing("u-joe", "Joe", 0)];
    const ranked = targetRows(rows, 100_000);
    expect(ranked.map((r) => r.standing.displayName)).toEqual(["Ella", "Sam", "Joe"]);
    expect(ranked.map((r) => r.isDone)).toEqual([true, false, false]);
    expect(ranked[0].progress).toBe(1);
    expect(ranked[1].progress).toBe(0.4);
  });

  it("aClubTotalAddsEveryoneUpAndListsWhoRowed", () => {
    const rows = [standing("u-sam", "Sam", 40_000), standing("u-ella", "Ella", 60_000), standing("u-joe", "Joe", 0)];
    expect(clubTotal(rows)).toBe(100_000);
    expect(contributors(rows).map((r) => r.displayName)).toEqual(["Ella", "Sam"]);
  });

  it("squadsRaceOnMetresPerRowerNotSize", () => {
    const seniors = { id: "s-seniors", name: "Seniors", memberIds: [] };
    const novices = { id: "s-novices", name: "Novices", memberIds: [] };
    const rows = [
      // Seniors: 3 rowers, 90,000 in all, 30,000 a rower.
      standing("a", "A", 30_000, [seniors.id]), standing("b", "B", 30_000, [seniors.id]), standing("c", "C", 30_000, [seniors.id]),
      // Novices: 2 rowers, 80,000 in all, 40,000 a rower: fewer metres, but ahead.
      standing("d", "D", 50_000, [novices.id]), standing("e", "E", 30_000, [novices.id]),
      standing("f", "F", 99_000),
    ];
    const ranked = squadRows(rows, [seniors, novices], [seniors.id, novices.id]);
    expect(ranked.map((r) => r.name)).toEqual(["Novices", "Seniors"]);
    expect(ranked.map((r) => r.perRowerM)).toEqual([40_000, 30_000]);
    expect(ranked.map((r) => r.totalM)).toEqual([80_000, 90_000]);
    // A squad no longer there is left out.
    expect(squadRows(rows, [seniors], [seniors.id, novices.id])).toHaveLength(1);
  });

  it("theProgressLineSaysWhereYouAre", () => {
    const rows = [standing("me", "Me", 120_000)];
    const done = progress(challenge(), rows, [], "me");
    expect(done?.isDone).toBe(true);
    expect(done?.text.startsWith("Done · ")).toBe(true);
    const total = progress(challenge("club_total", { targetM: 240_000 }), rows, [], "me");
    expect(total?.fraction).toBe(0.5);
    expect(total?.isDone).toBe(false);
  });

  // MARK: - Erg events

  const event = (distanceM: number | null = 2000, durationMs: number | null = null): ErgEvent => ({
    id: "e-1", clubId: "club-1", title: "Club 2k day", distanceM, durationMs, startsAt: when("2026-11-07", 9), endsAt: when("2026-11-07", 12),
  });

  it("anEventTakesItsPieceOnly", () => {
    const twoK = event();
    expect(pieceLabel(twoK)).toBe("2k");
    expect(accepts(twoK, 2000, 420_000)).toBe(true);
    expect(accepts(twoK, 1999, 420_000)).toBe(false);
    const thirty = event(null, 30 * 60_000);
    expect(pieceLabel(thirty)).toBe("30min");
    expect(accepts(thirty, 8000, 30 * 60_000 + 1500)).toBe(true);
    expect(accepts(thirty, 8000, 30 * 60_000 + 30_000)).toBe(false);
    expect(pieceLabel({ distanceM: 750, durationMs: null })).toBe("750m");
    expect(pieceLabel({ distanceM: null, durationMs: 90_000 })).toBe("1min 30s");
  });

  it("anEventTakesPostsUntilSixHoursAfterItEnds", () => {
    const twoK = event();
    expect(isOpenForPosting(twoK, when("2026-11-07", 8))).toBe(false);
    expect(isOpenForPosting(twoK, when("2026-11-07", 10))).toBe(true);
    expect(isOpenForPosting(twoK, when("2026-11-07", 17))).toBe(true);
    expect(isOpenForPosting(twoK, when("2026-11-07", 19))).toBe(false);
    expect(eventStatus(twoK, when("2026-11-07", 13))).toBe("finished");
  });

  it("theBoardIsFastestFirstForADistanceAndFurthestForATime", () => {
    const result = (displayName: string, distanceM: number, timeMs: number): ErgEventResult => ({ userId: displayName, displayName, distanceM, timeMs });
    const rows = [result("Slow", 2000, 430_000), result("Fast", 2000, 401_000)];
    expect(eventBoard(rows, event()).map((r) => r.displayName)).toEqual(["Fast", "Slow"]);
    const timed = [result("Short", 7800, 1_800_000), result("Long", 8100, 1_800_000)];
    expect(eventBoard(timed, event(null, 1_800_000)).map((r) => r.displayName)).toEqual(["Long", "Short"]);
    expect(splitMs(rows[1])).toBe(100_250);
  });
});

describe("ChallengeGroups", () => {
  it("onNowEndsSoonestComingUpStartsSoonestFinishedMostRecentFirst", () => {
    const c = (id: string, startsOn: string, endsOn: string) => challenge("target", { id, startsOn, endsOn });
    const found = groups([
      c("late", "2026-11-01", "2026-12-20"), c("soon", "2026-11-05", "2026-11-30"),
      c("next", "2026-12-10", "2026-12-31"), c("later", "2027-01-05", "2027-01-31"),
      c("old", "2026-09-01", "2026-09-30"), c("recent", "2026-10-01", "2026-10-31"),
    ], "2026-11-28");
    expect(found.onNow.map((x) => x.id)).toEqual(["soon", "late"]);
    expect(found.comingUp.map((x) => x.id)).toEqual(["next", "later"]);
    expect(found.finished.map((x) => x.id)).toEqual(["recent", "old"]);
  });
});

describe("ChallengeEditorRules", () => {
  const draft = (o: Partial<Parameters<typeof problem>[0]> = {}) => ({
    kind: "target" as ChallengeKind, title: "100km in November", targetM: 100_000, squadIds: [] as string[], squadCount: 3, startsOn: "2026-11-01", endsOn: "2026-11-30", ...o,
  });

  it("aNameAndEnoughMetresAreNeeded", () => {
    expect(problem(draft())).toBeNull();
    expect(problem(draft({ title: "   " }))).toBe("Give the challenge a name.");
    expect(problem(draft({ targetM: 999 }))).toBe("Set the metres to aim for: 1,000 or more.");
    expect(problem(draft({ targetM: null }))).toBe("Set the metres to aim for: 1,000 or more.");
    expect(problem(draft({ kind: "club_total", targetM: 1000 }))).toBeNull();
  });

  it("twoSquadsAtLeast", () => {
    expect(problem(draft({ kind: "squads", squadCount: 1 }))).toBe("Squad against squad needs two squads: make them in Squads first.");
    expect(problem(draft({ kind: "squads", squadIds: ["s-1"] }))).toBe("Choose at least two squads.");
    expect(problem(draft({ kind: "squads", squadIds: ["s-1", "s-2"] }))).toBeNull();
    // Metres are not asked for: squads race on metres per rower.
    expect(problem(draft({ kind: "squads", targetM: null, squadIds: ["s-1", "s-2"] }))).toBeNull();
  });

  it("yearLimit", () => {
    expect(problem(draft({ startsOn: "2026-01-01", endsOn: "2027-01-02" }))).toBeNull();
    expect(problem(draft({ startsOn: "2026-01-01", endsOn: "2027-01-03" }))).toBe("A challenge can last up to a year.");
    expect(problem(draft({ startsOn: "2026-11-02", endsOn: "2026-11-01" }))).toBe("The challenge has to end on or after the day it starts.");
  });
});

describe("ErgEventEditorRules", () => {
  const draft = (o: Partial<Parameters<typeof ergEventProblem>[0]> = {}) => ({
    title: "Club 2k day", isDistance: true, distanceM: 2000, durationMs: null, timeTyped: false,
    startsAt: when("2026-11-07", 9), endsAt: when("2026-11-07", 12), ...o,
  });

  it("aNameAndAPieceAreNeeded", () => {
    expect(ergEventProblem(draft())).toBeNull();
    expect(ergEventProblem(draft({ title: "  " }))).toBe("Give the event a name.");
    expect(ergEventProblem(draft({ distanceM: null }))).toBe("Set the distance: 100 to 100,000 metres.");
    expect(ergEventProblem(draft({ distanceM: 99 }))).toBe("Set the distance: 100 to 100,000 metres.");
    expect(ergEventProblem(draft({ distanceM: 100_001 }))).toBe("Set the distance: 100 to 100,000 metres.");
    expect(ergEventProblem(draft({ distanceM: 100 }))).toBeNull();
  });

  it("aTimeIsThirtySecondsToTwoHoursAndMustBeReadable", () => {
    const timed = { isDistance: false, distanceM: null };
    expect(ergEventProblem(draft({ ...timed, durationMs: 1_800_000 }))).toBeNull();
    expect(ergEventProblem(draft({ ...timed, durationMs: null }))).toBe("Set the time: 30 seconds to 2 hours.");
    expect(ergEventProblem(draft({ ...timed, durationMs: 29_000 }))).toBe("Set the time: 30 seconds to 2 hours.");
    expect(ergEventProblem(draft({ ...timed, durationMs: 7_200_001 }))).toBe("Set the time: 30 seconds to 2 hours.");
    expect(ergEventProblem(draft({ ...timed, durationMs: null, timeTyped: true }))).toBe("That isn’t a time: minutes and seconds go up to 59.");
  });

  it("itEndsAfterItStartsAndLastsUpToTwoWeeks", () => {
    expect(ergEventProblem(draft({ endsAt: when("2026-11-07", 9) }))).toBe("The event has to end after it starts.");
    expect(ergEventProblem(draft({ endsAt: when("2026-11-21", 9) }))).toBeNull();
    expect(ergEventProblem(draft({ endsAt: when("2026-11-21", 10) }))).toBe("A club test day can last up to two weeks.");
  });
});

describe("ChallengesAndErgEventsInOneList", () => {
  const ev = (id: string, startsAt: Date, endsAt: Date): ErgEvent => ({ id, clubId: "club-1", title: id, distanceM: 2000, durationMs: null, startsAt, endsAt });
  const ids = (items: { type: string; challenge?: Challenge; event?: ErgEvent }[]) => items.map((i) => (i.type === "event" ? i.event!.id : i.challenge!.id));

  it("eachGroupIsOrderedAcrossBothKinds", () => {
    const now = when("2026-11-28", 9);
    const g = listGroups(
      [challenge("target", { id: "c-ends-30th" }), challenge("target", { id: "c-later", startsOn: "2026-12-20", endsOn: "2027-01-05" }), challenge("target", { id: "c-old", startsOn: "2026-10-01", endsOn: "2026-10-31" })],
      [ev("e-today", when("2026-11-28", 8), when("2026-11-28", 12)), ev("e-next", when("2026-12-05", 9), when("2026-12-05", 12)), ev("e-old", when("2026-11-07", 9), when("2026-11-07", 12))],
      now,
    );
    expect(ids(g.onNow)).toEqual(["e-today", "c-ends-30th"]);
    expect(ids(g.comingUp)).toEqual(["e-next", "c-later"]);
    expect(ids(g.finished)).toEqual(["e-old", "c-old"]);
  });
});
