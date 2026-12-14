import { describe, expect, it } from "vitest";
import type { ClubMember } from "../../rules/calendarTypes";
import { at, practice, water } from "../../rules/testFixtures";
import type { MonthData } from "../calendarTypes";
import { nextSessionId, weekAgenda } from "./weekAgenda";

const empty = (): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
});
const member = (id: string, gender: "M" | "F" | null, category: "senior" | "novice" | null, side: ClubMember["side"] = null): ClubMember =>
  ({ id, displayName: id, side, gender, category });
const MONDAY = at(2026, 12, 7);
const TODAY = at(2026, 12, 8);

describe("weekAgenda", () => {
  it("buildsSevenDaysFromTheGivenMonday", () => {
    const days = weekAgenda(MONDAY, empty(), TODAY);
    expect(days).toHaveLength(7);
    expect(days[0].day).toEqual(MONDAY);
    expect(days[6].day).toEqual(at(2026, 12, 13));
    expect(days.map((d) => d.isToday)).toEqual([false, true, false, false, false, false, false]);
  });

  it("anEmptyWeekIsSevenEmptyDays", () => {
    expect(weekAgenda(MONDAY, empty(), TODAY).every((d) => d.sessions.length === 0)).toBe(true);
  });

  it("countsAPracticeAndPutsCoxesInTheirGroup", () => {
    const p = practice(at(2026, 12, 8, 6, 30), { title: "Water" });
    const members = [
      member("sm1", "M", "senior"), member("sm2", "M", "senior"), member("cox", "M", "senior", "cox"),
      member("sw1", "F", "senior"), member("nm1", "M", "novice"), member("nw1", "F", "novice"), member("x", null, null),
      member("c1", "M", "senior"), member("c2", "F", "novice"), member("n1", "M", "novice"), member("n2", "F", "senior"),
    ];
    const going = ["sm1", "sm2", "cox", "sw1", "nm1", "nw1", "x"];
    const cant = ["c1", "c2"];
    const none = ["n1", "n2"];
    const m: MonthData = {
      ...empty(), practices: [p],
      practiceAudiences: { [p.id]: new Set([...going, ...cant, ...none]) },
      responses: {
        [p.id]: [
          ...going.map((u) => ({ practiceId: p.id, userId: u, answer: "going" as const, reason: null, checkedInAt: null })),
          ...cant.map((u) => ({ practiceId: p.id, userId: u, answer: "cant" as const, reason: null, checkedInAt: null })),
        ],
      },
    };
    const [s] = weekAgenda(MONDAY, m, TODAY, members)[1].sessions;
    expect(s).toMatchObject({ id: p.id, kind: "practice", title: "Water", coming: 7, cant: 2, noAnswer: 2, cancelled: false, boats: [] });
    expect(s.start).toEqual(p.startsAt);
    expect(s.groups).toEqual({ seniorMen: 3, seniorWomen: 1, noviceMen: 1, noviceWomen: 1, notSet: 1 });
  });

  it("aRowerWithNoGenderLandsInNotSetAndAnUnknownRowerToo", () => {
    const p = practice(at(2026, 12, 8, 6, 30));
    const m: MonthData = {
      ...empty(), practices: [p], practiceAudiences: { [p.id]: new Set(["a", "ghost"]) },
      responses: { [p.id]: ["a", "ghost"].map((u) => ({ practiceId: p.id, userId: u, answer: "going" as const, reason: null, checkedInAt: null })) },
    };
    const [s] = weekAgenda(MONDAY, m, TODAY, [member("a", null, "senior")])[1].sessions;
    expect(s.groups.notSet).toBe(2);
    expect(s.coming).toBe(2);
  });

  it("aCancelledPracticeIsKeptWithZeroCounts", () => {
    const p = practice(at(2026, 12, 8, 6, 30), { cancelled: true });
    const m: MonthData = {
      ...empty(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) },
      responses: { [p.id]: [{ practiceId: p.id, userId: "a", answer: "going", reason: null, checkedInAt: null }] },
    };
    const [s] = weekAgenda(MONDAY, m, TODAY, [member("a", "M", "senior")])[1].sessions;
    expect(s).toMatchObject({ cancelled: true, coming: 0, cant: 0, noAnswer: 0 });
    expect(s.groups.seniorMen).toBe(0);
  });

  it("aPracticeWithNobodyInvitedReadsZero", () => {
    const p = practice(at(2026, 12, 8, 6, 30));
    const [s] = weekAgenda(MONDAY, { ...empty(), practices: [p] }, TODAY)[1].sessions;
    expect(s).toMatchObject({ coming: 0, cant: 0, noAnswer: 0 });
  });

  it("boatsOfAWaterSessionPlannedForAPracticeShowOnThePracticeAndNotTwice", () => {
    const p = practice(at(2026, 12, 8, 6, 30));
    const w = water(at(2026, 12, 8, 6, 30), { practiceId: p.id });
    const stand = water(at(2026, 12, 9, 7, 0));
    const m: MonthData = { ...empty(), practices: [p], waterSessions: [w, stand], waterBoatNames: { [w.id]: ["Alice", "Bob"], [stand.id]: ["Carol"] } };
    const days = weekAgenda(MONDAY, m, TODAY);
    expect(days[1].sessions.map((s) => [s.kind, s.boats])).toEqual([["practice", ["Alice", "Bob"]]]);
    expect(days[2].sessions.map((s) => [s.kind, s.boats])).toEqual([["water", ["Carol"]]]);
  });

  it("landSessionsAndEventsAreSessionsToo", () => {
    const m: MonthData = {
      ...empty(),
      workouts: [{ id: "w1", clubId: "c", title: "Steady", workoutDate: "2026-12-10", startTime: "07:00" }],
      events: [{ id: "e1", clubId: "c", kind: "race", name: "Head", firstDay: "2026-12-12", lastDay: "2026-12-13", place: null, note: null, asksAvailability: true, squadIds: [] }],
      eventAudiences: { e1: new Set(["a", "b"]) },
      eventResponses: { e1: [{ eventId: "e1", userId: "a", canCome: true, reason: null }] },
    };
    const days = weekAgenda(MONDAY, m, TODAY, [member("a", "F", "senior")]);
    expect(days[3].sessions).toMatchObject([{ id: "w1", kind: "land", title: "Steady" }]);
    expect(days[5].sessions[0]).toMatchObject({ id: "e1", kind: "event", title: "Head", start: null, coming: 1, noAnswer: 1 });
    expect(days[5].sessions[0].groups.seniorWomen).toBe(1);
    expect(days[6].sessions[0].id).toBe("e1");
  });

  it("sessionsOfADayAreInTimeOrder", () => {
    const late = practice(at(2026, 12, 8, 18, 0), { title: "Late" });
    const early = practice(at(2026, 12, 8, 6, 30), { title: "Early" });
    const [a, b] = weekAgenda(MONDAY, { ...empty(), practices: [late, early] }, TODAY)[1].sessions;
    expect([a.title, b.title]).toEqual(["Early", "Late"]);
  });
});

describe("nextSessionId", () => {
  const m = (): MonthData => ({ ...empty(), practices: [practice(at(2026, 12, 8, 6, 30)), practice(at(2026, 12, 9, 6, 30))] });
  it("picksTheFirstSessionStartingAtOrAfterNow", () => {
    const data = m();
    const days = weekAgenda(MONDAY, data, TODAY);
    expect(nextSessionId(days, at(2026, 12, 8, 6, 30))).toBe(data.practices[0].id);
    expect(nextSessionId(days, at(2026, 12, 8, 6, 31))).toBe(data.practices[1].id);
  });
  it("isNullWhenNothingIsLeft", () => {
    expect(nextSessionId(weekAgenda(MONDAY, m(), TODAY), at(2026, 12, 20))).toBeNull();
    expect(nextSessionId(weekAgenda(MONDAY, empty(), TODAY), TODAY)).toBeNull();
  });
});
