import { describe, expect, test } from "vitest";
import { boat } from "../boats/boatFixtures";
import type { MonthData } from "../calendar/calendarTypes";
import type { NeedLine } from "../needs/needsYouRules";
import type { AttendanceMark, ClubMember, Practice, PracticeResponse, WaterSession } from "../rules/calendarTypes";
import { partsText } from "../shared/display";
import { clubOverview, lastWindow, mergeMonths, monthsToLoad, nextWindow, type OverviewInput, type OverviewWorkout } from "./clubOverview";

const TODAY = new Date(2026, 11, 14); // Monday 14 Dec 2026, local

const at = (month: number, day: number, hour = 7) => new Date(2026, month, day, hour);

function practice(id: string, startsAt: Date, o: Partial<Practice> = {}): Practice {
  return {
    id, clubId: "c", seriesId: null, startsAt, endsAt: new Date(startsAt.getTime() + 3_600_000), title: id, place: null, remind: false,
    cancelled: false, createdBy: null, squadIds: [], kind: "practice", plan: [], rounds: 1, ...o,
  };
}

const session = (id: string, practiceId: string): WaterSession => ({
  id, clubId: "c", practiceId, eventId: null, title: id, startsAt: at(11, 15), endsAt: at(11, 15, 9), meetAt: null, plan: null, createdBy: null,
});

const answer = (practiceId: string, userId: string, a: "going" | "cant" | null, checkedIn = false): PracticeResponse => ({
  practiceId, userId, answer: a, reason: null, checkedInAt: checkedIn ? at(11, 8) : null,
});

const mark = (practiceId: string, userId: string): AttendanceMark => ({ practiceId, userId, mark: "present", setBy: null, setAt: at(11, 8) });

const members: ClubMember[] = ["r1", "r2", "r3", "r4", "r5"].map((id) => ({
  id, displayName: `Rower ${id}`, side: id === "r4" ? "cox" : null, gender: id === "r4" ? null : "M", category: id === "r4" ? null : "senior",
}));

const emptyMonth = (): MonthData => ({
  weekStartsOn: "monday", from: new Date(2026, 10, 30), to: new Date(2027, 0, 4), practices: [], practiceAudiences: {}, responses: {}, events: [],
  eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
});

const line = (key: string, rowerId?: string): NeedLine => ({
  kind: rowerId ? "notAnswered" : "notCrewed", rowerId, text: "x", fix: "remind", key, name: key, group: null, facts: [],
});

function input(o: Partial<OverviewInput> = {}): OverviewInput {
  return {
    month: emptyMonth(), lines: [], followUps: new Map(), squadCoaches: new Map(), workouts: [], members,
    squads: [{ id: "sa", name: "Senior men", memberIds: ["r1", "r2", "r3"] }, { id: "sb", name: "Novices", memberIds: ["r4"] }],
    marks: [], boats: [], coaches: [], people: new Map(), filter: { coach: "all", squad: "all" }, myId: "me", ...o,
  };
}

const workout = (id: string, workoutDate: string, audience: string[], statuses: Record<string, OverviewWorkout["statuses"] extends ReadonlyMap<string, infer S> ? S : never>): OverviewWorkout => ({
  id, workoutDate, audience: new Set(audience), statuses: new Map(Object.entries(statuses)),
});

describe("club overview", () => {
  test("plannedCardCountsPracticesBoatsAndEmptySeatsInTheNextSevenDays", () => {
    const month = {
      ...emptyMonth(),
      practices: [
        practice("p1", at(11, 15)), practice("p2", at(11, 20)), practice("p3", at(11, 16), { cancelled: true }),
        practice("p4", at(11, 21)), // day 8: outside
        practice("p5", at(11, 17)),
      ],
      waterSessions: [session("w1", "p1"), session("w2", "p2")],
    };
    // A coxed four with three rowers seated leaves a seat and the cox's; a pair with nobody counts both seats.
    const boats = [boat("b1", "w1", ["r1", "r2", "r3"], { boatType: "4+" }), boat("b2", "w2", [], { boatType: "2x" })];
    const { planned } = clubOverview(input({ month, boats }), TODAY);
    expect(planned).toEqual({ practices: 3, withBoats: 2, emptySeats: 4 });
  });

  test("comingCardGroupsBySquadWholeClubAndNoSquadAndKeepsACoxWithNoCategory", () => {
    const month = {
      ...emptyMonth(),
      practices: [practice("p1", at(11, 15), { squadIds: ["sa"] }), practice("p2", at(11, 16)), practice("p3", at(11, 17), { squadIds: ["sb"] })],
      practiceAudiences: { p1: new Set(["r1", "r2", "r3"]), p2: new Set(["r1", "r2", "r3", "r4", "r5"]), p3: new Set(["r5"]) },
      responses: {
        p1: [answer("p1", "r1", "going"), answer("p1", "r2", "cant"), answer("p1", "r3", null)],
        p2: [answer("p2", "r4", "going"), answer("p2", "r5", "going")],
      },
    };
    const { coming } = clubOverview(input({ month }), TODAY);
    expect(coming.bySquad).toEqual([
      { squadId: "sa", name: "Senior men", answered: 2, of: 3 },
      { squadId: null, name: "Whole club", answered: 2, of: 5 },
      { squadId: null, name: "No squad", answered: 0, of: 1 }, // r5 asked to the novices' practice but in no squad
    ]);
  });

  test("recordsCardCountsRegistersAndWorkoutsWhereEveryoneWhoCameHasAResult", () => {
    const month = {
      ...emptyMonth(),
      practices: [
        practice("q1", at(11, 8)), practice("q2", at(11, 10)), practice("q3", at(11, 9), { cancelled: true }),
        practice("q4", at(11, 6)), // before the last 7 days
        practice("q5", at(11, 14)), // today
      ],
      responses: { q1: [answer("q1", "r1", "going", true), answer("q1", "r2", "going", true)], q2: [answer("q2", "r1", "going", true)] },
    };
    const workouts = [
      workout("w1", "2026-12-08", ["r1", "r2"], { r1: { kind: "done" }, r2: { kind: "notYet" } }), // r2 came, no result
      workout("w2", "2026-12-10", ["r1", "r2"], { r1: { kind: "done" }, r2: { kind: "absent" } }), // only r1 came
      workout("w3", "2026-12-01", ["r1"], { r1: { kind: "done" } }), // too old
    ];
    const { records } = clubOverview(input({ month, workouts, marks: [mark("q1", "r1"), mark("q5", "r1")] }), TODAY);
    expect(records).toEqual({ registersTaken: 1, firstUntaken: "q2", pastPractices: 2, workoutsComplete: 1, workouts: 2 });
  });

  test("aWorkoutNobodyCheckedInForIsLeftOutOfBothRecordsCounts", () => {
    const month = {
      ...emptyMonth(),
      practices: [practice("q1", at(11, 8))],
      responses: { q1: [answer("q1", "r1", "going", true), answer("q1", "r2", "going", true)] },
    };
    const workouts = [
      workout("w1", "2026-12-08", ["r1", "r2"], { r1: { kind: "done" }, r2: { kind: "notYet" } }), // came, one result missing
      workout("w2", "2026-12-09", ["r1", "r2"], { r1: { kind: "done" }, r2: { kind: "done" } }), // no check-ins that day
    ];
    const { records } = clubOverview(input({ month, workouts }), TODAY);
    expect(records).toMatchObject({ workoutsComplete: 0, workouts: 1 });
    expect(partsText(records.workoutsComplete, records.workouts)).toBe("0% · 0 of 1");
    const none = clubOverview(input({ month, workouts: [workouts[1]] }), TODAY).records;
    expect(partsText(none.workoutsComplete, none.workouts)).toBe("No sessions yet");
  });

  test("attentionCardCountsBySquadAndByCoachAndNamesAFormerCoach", () => {
    const lines = [line("k1", "r1"), line("k2", "r1"), line("k3", "r2"), line("k4", "r5"), line("k5")];
    const followUps = new Map([["k1", { coachId: "c1" }], ["k3", { coachId: "gone" }]]);
    const { attention } = clubOverview(input({
      lines, followUps, coaches: [{ id: "c1", name: "Cara" }], people: new Map([["gone", "Old Coach"]]),
    }), TODAY);
    expect(attention).toEqual({
      bySquad: [{ squadId: "sa", name: "Senior men", count: 3 }, { squadId: null, name: "No squad", count: 1 }, { squadId: null, name: "Boats", count: 1 }],
      byCoach: [{ coachId: "c1", name: "Cara", assigned: 1 }, { coachId: "gone", name: "Old Coach (no longer a coach)", assigned: 1 }],
      unassigned: 3,
      flaggedRowers: 3,
    });
  });

  test("aClubWithNothingGivesZerosAndNoSessionsYetCopy", () => {
    const cards = clubOverview(input(), TODAY);
    expect(cards).toEqual({
      planned: { practices: 0, withBoats: 0, emptySeats: 0 },
      coming: { bySquad: [] },
      records: { registersTaken: 0, firstUntaken: null, pastPractices: 0, workoutsComplete: 0, workouts: 0 },
      attention: { bySquad: [], byCoach: [], unassigned: 0, flaggedRowers: 0 },
    });
    expect(partsText(cards.records.registersTaken, cards.records.pastPractices)).toBe("No sessions yet");
  });

  test("theCoachFilterNarrowsEveryCard", () => {
    const month = {
      ...emptyMonth(),
      practices: [practice("p1", at(11, 15), { squadIds: ["sa"] }), practice("p2", at(11, 16), { squadIds: ["sb"] })],
      practiceAudiences: { p1: new Set(["r1"]), p2: new Set(["r4"]) },
    };
    const lines = [line("k1", "r1"), line("k2", "r4")];
    const cards = clubOverview(input({ month, lines, squadCoaches: new Map([["sa", ["me"]]]), filter: { coach: "me", squad: "all" } }), TODAY);
    expect(cards.planned.practices).toBe(1);
    expect(cards.coming.bySquad.map((g) => g.name)).toEqual(["Senior men"]);
    expect(cards.attention.flaggedRowers).toBe(1);
  });

  test("theWindowsRunTodayThroughSixDaysAheadAndSevenDaysBackToYesterday", () => {
    expect(nextWindow(TODAY)).toEqual({ from: new Date(2026, 11, 14), to: new Date(2026, 11, 21) });
    expect(lastWindow(TODAY)).toEqual({ from: new Date(2026, 11, 7), to: new Date(2026, 11, 14) });
  });

  test("aWindowThatCrossesAMonthEndLoadsBothMonthsAndCountsAPracticeReadTwiceOnce", () => {
    const newYear = new Date(2026, 11, 30);
    expect(monthsToLoad(newYear)).toEqual([new Date(2026, 11, 1), new Date(2027, 0, 1)]);
    expect(monthsToLoad(TODAY)).toEqual([new Date(2026, 11, 1)]);
    expect(monthsToLoad(new Date(2027, 0, 3))).toEqual([new Date(2026, 11, 1), new Date(2027, 0, 1)]); // the last 7 days reach back to December
    const dec = { ...emptyMonth(), practices: [practice("a", at(11, 31)), practice("old", at(11, 25))] };
    const jan = { ...emptyMonth(), practices: [practice("a", at(11, 31)), practice("b", at(0, 2))].map((p) => (p.id === "b" ? { ...p, startsAt: new Date(2027, 0, 2, 7) } : p)) };
    const cards = clubOverview(input({ month: mergeMonths(dec, jan), marks: [mark("old", "r1")] }), newYear);
    expect(cards.planned.practices).toBe(2); // a (31 Dec) once, b (2 Jan)
    expect(cards.records).toMatchObject({ pastPractices: 1, registersTaken: 1 }); // old (25 Dec) from the December read
  });
});
