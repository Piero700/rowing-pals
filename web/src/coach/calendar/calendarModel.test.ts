import { describe, expect, it } from "vitest";
import type { MonthData } from "./calendarTypes";
import * as Model from "./calendarModel";
import { at, event, practice, water, workout } from "../rules/testFixtures";
import type { Practice } from "../rules/calendarTypes";

// The coach's Calendar from a loaded month (CoachCalendarViewModel). Fri 4 Dec 2026 at 07:00 is the practice.
const empty = (): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
});
const answer = (p: Practice, userId: string, a: "going" | "cant" | null) => ({ practiceId: p.id, userId, answer: a, reason: null, checkedInAt: null });
const day = at(2026, 12, 4);

describe("boats and erg sessions inside the session (decision 123)", () => {
  const boatsPlanned = () => {
    const p = practice(at(2026, 12, 4, 7), { minutes: 90 });
    const session = water(at(2026, 12, 4, 7), { practiceId: p.id });
    return { m: { ...empty(), practices: [p], waterSessions: [session], waterBoats: { [session.id]: { boats: 2, rowers: 8, sent: 1 } } }, p, session };
  };

  it("foldedWaterNotCounted", () => {
    const { m, p } = boatsPlanned();
    expect(Model.chipsOn(m, day)).toHaveLength(1);
    expect(Model.waterSessionsOn(m, day)).toEqual([]);
    expect(Model.waterIn(m, p)).toHaveLength(1);
  });

  it("foldedWaterStandsAloneWhenThePracticeIsCancelled", () => {
    const { m, p } = boatsPlanned();
    const cancelled = { ...m, practices: [{ ...p, cancelled: true }] };
    expect(Model.waterSessionsOn(cancelled, day)).toHaveLength(1);
    expect(Model.waterIn(cancelled, cancelled.practices[0])).toEqual([]);
    expect(Model.chipsOn(cancelled, day)).toHaveLength(1);
  });

  it("landSessionInsideAPracticeHasNoChipOfItsOwn", () => {
    const p = practice(at(2026, 12, 4, 7), { minutes: 90 });
    const m = { ...empty(), practices: [p], workouts: [workout("07:30:00", "2026-12-04"), workout("18:00:00", "2026-12-04")] };
    expect(Model.workoutsIn(m, p)).toHaveLength(1);
    expect(Model.otherWorkoutsOn(m, day)).toHaveLength(1);
    expect(Model.chipsOn(m, day).map((c) => c.time)).toEqual(["07:00", "18:00"]);
    expect(Model.hasInside(m, p)).toBe(true);
  });
});

describe("the open week’s chips", () => {
  it("aChipShowsTheTimeAndHowManySaidAvailable", () => {
    const p = practice(at(2026, 12, 4, 6, 30));
    const m = {
      ...empty(), practices: [p], practiceAudiences: { [p.id]: new Set(["a", "b", "c", "d"]) },
      responses: { [p.id]: [answer(p, "a", "going"), answer(p, "b", "going"), answer(p, "c", "going"), answer(p, "d", "cant")] },
    };
    expect(Model.chipsOn(m, day)).toEqual([{ time: "06:30", kind: { type: "session", icon: "water" }, mark: { type: "availableCount", count: 3 } }]);
  });

  it("racesComeFirstWithHowManyCanRace", () => {
    const race = { ...event("2026-12-04"), place: null, note: null, asksAvailability: true, squadIds: [] };
    const m = { ...empty(), events: [race], eventAudiences: { [race.id]: new Set(["a", "b"]) }, eventResponses: { [race.id]: [{ eventId: race.id, userId: "a", canCome: true, reason: null }] },
      practices: [practice(at(2026, 12, 4, 6, 30))] };
    const chips = Model.chipsOn(m, day);
    expect(chips[0]).toEqual({ time: null, kind: { type: "race" }, mark: { type: "availableCount", count: 1 } });
    expect(chips).toHaveLength(2);
  });

  it("anEventThatDoesNotAskHasNoMark", () => {
    const e = { ...event("2026-12-04"), kind: "event" as const, place: null, note: null, asksAvailability: false, squadIds: [] };
    expect(Model.chipsOn({ ...empty(), events: [e] }, day)).toEqual([{ time: null, kind: { type: "session", icon: "calendar" }, mark: { type: "none" } }]);
  });

  it("aCancelledPracticeHasNoChip", () => {
    const m = { ...empty(), practices: [practice(at(2026, 12, 4, 6, 30), { cancelled: true })] };
    expect(Model.chipsOn(m, day)).toEqual([]);
  });
});

describe("the day’s text", () => {
  it("boatsLineReadsLikeThePhone", () => {
    const m = { ...empty(), waterBoats: { a: { boats: 4, rowers: 12, sent: 4 }, b: { boats: 4, rowers: 12, sent: 0 }, c: { boats: 4, rowers: 12, sent: 1 }, d: { boats: 1, rowers: 1, sent: 0 } } };
    expect(Model.boatsLine(m, { id: "a" })).toBe("4 boats crewed · 12 rowers · published");
    expect(Model.boatsLine(m, { id: "b" })).toBe("4 boats crewed · 12 rowers · not published");
    expect(Model.boatsLine(m, { id: "c" })).toBe("4 boats crewed · 12 rowers · 1 of 4 published");
    expect(Model.boatsLine(m, { id: "d" })).toBe("1 boat crewed · 1 rower · not published");
    expect(Model.boatsLine(m, { id: "none" })).toBe("No boats yet");
  });

  it("todayShowsTomorrowToo", () => {
    const today = at(2026, 12, 4);
    expect(Model.shownDays(today, today)).toEqual([at(2026, 12, 4), at(2026, 12, 5)]);
    expect(Model.shownDays(at(2026, 12, 9), today)).toEqual([at(2026, 12, 9)]);
    expect(Model.heading(today, today)).toBe("Today · Fri 4 Dec");
    expect(Model.heading(at(2026, 12, 5), today)).toBe("Tomorrow · Sat 5 Dec");
    expect(Model.heading(at(2026, 12, 9), today)).toBe("Wed 9 Dec");
  });

  it("squadTextNamesTheSquadsOrTheWholeClub", () => {
    const m = { ...empty(), squadNames: { s1: "Novice men", s2: "Senior women" } };
    expect(Model.squadText(m, practice(day))).toBe("Whole club");
    expect(Model.squadText(m, practice(day, { squadIds: ["s2", "s1"] }))).toBe("Novice men, Senior women");
    expect(Model.squadText(m, practice(day, { squadIds: ["gone"] }))).toBe("Squads");
  });

  it("upcomingEventsAreTheNextThreeFromToday", () => {
    const e = (first: string) => ({ ...event(first), place: null, note: null, asksAvailability: true, squadIds: [] });
    const m = { ...empty(), events: [e("2026-12-01"), e("2026-12-04"), e("2026-12-10"), e("2026-12-12"), e("2026-12-20")] };
    expect(Model.upcomingEvents(m, day).map((x) => x.firstDay)).toEqual(["2026-12-04", "2026-12-10", "2026-12-12"]);
  });

  it("nextWeekSummaryNamesTheQuietestPractice", () => {
    const a = practice(at(2026, 12, 8, 6, 30), { title: "Water" });
    const b = practice(at(2026, 12, 10, 17, 0), { title: "Erg" });
    const next = {
      practices: [a, b],
      audiences: { [a.id]: new Set(["u1", "u2", "u3"]), [b.id]: new Set(["u1", "u2"]) },
      responses: { [a.id]: [answer(a, "u1", "going"), answer(a, "u2", "going")], [b.id]: [answer(b, "u1", "going"), answer(b, "u3", "cant")] },
    };
    expect(Model.nextWeekSummary(next)).toBe("1 of 3 rowers have answered every session. Thu 17:00 Erg: 1 available.");
    expect(Model.nextWeekSummary({ practices: [], audiences: {}, responses: {} })).toBeNull();
  });
});
