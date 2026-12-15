import { describe, expect, it } from "vitest";
import { at, practice } from "../../rules/testFixtures";
import type { CoachWorkout, WaterSession } from "../../rules/calendarTypes";
import type { MonthData } from "../calendarTypes";
import { copyRows, uncopiedOutings } from "./copyWeek";
import { moveEffects, moveHeading, moveProblem, moveTarget } from "./moveRules";

const month = (over: Partial<MonthData> = {}): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: { s1: "Seniors" }, ...over,
});
const erg = (over: Partial<CoachWorkout>): CoachWorkout => ({ id: "w", clubId: "c-1", title: "3 × 2k", workoutDate: "2026-12-08", startTime: null, ...over });
const WEEK = at(2026, 12, 14);
const NOW = at(2026, 12, 13, 12);
const p = (id: string, d: number, over = {}) => practice(at(2026, 12, d, 6, 30), { id, title: id, ...over });

describe("copyRows", () => {
  it("listsLastWeekAWeekLaterSoonestFirst", () => {
    const before = month({ practices: [p("b", 9, { squadIds: ["s1"] }), p("a", 7), p("other week", 15), p("off", 8, { cancelled: true })], workouts: [erg({})] });
    const rows = copyRows(WEEK, before, month(), NOW);
    expect(rows.map((r) => [r.id, r.day.getDate(), r.start?.getDate(), r.ticked])).toEqual([["a", 14, 14, true], ["w", 15, undefined, true], ["b", 16, 16, true]]);
    expect(rows[2].squads).toBe("Seniors");
    expect(rows[0].start).toEqual(at(2026, 12, 14, 6, 30));
  });

  it("leavesUntickedWhatIsThereAndTestDays", () => {
    const before = month({
      practices: [p("weekly", 7), p("called off", 8), p("2k", 9)],
      workouts: [erg({ id: "own", practiceId: "2k", testKey: "2k" }), erg({ id: "test", testKey: "5k" }), erg({ id: "twice", startTime: "18:00:00" })],
    });
    const target = month({
      practices: [p("x", 14, { title: "Weekly " }), p("y", 15, { title: "called off", cancelled: true }), p("z", 16, { startsAt: at(2026, 12, 16, 7), title: "2k" })],
      workouts: [erg({ id: "t", workoutDate: "2026-12-15", startTime: "18:00" })],
    });
    const rows = copyRows(WEEK, before, target, NOW);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.note]))).toEqual({
      weekly: "Already in this week", "called off": "Cancelled in this week", "2k": "Test day", test: "Test day", twice: "Already in this week",
    });
    expect(rows.some((r) => r.ticked || r.blocked)).toBe(false);
  });

  it("blocksWhatWouldAlreadyHaveStarted", () => {
    const now = at(2026, 12, 15, 12);
    const rows = copyRows(WEEK, month({ practices: [p("mon", 7), p("wed", 9)], workouts: [erg({})] }), month(), now);
    expect(rows.map((r) => [r.id, r.blocked, r.ticked])).toEqual([["mon", true, false], ["w", false, true], ["wed", false, true]]);
  });

  it("countsOutingsThatAskNobody", () => {
    const w = (over: Partial<WaterSession>) => ({ id: "x", clubId: "c-1", practiceId: null, eventId: null, title: "Pairs", startsAt: at(2026, 12, 8, 7), endsAt: at(2026, 12, 8, 8), ...over }) as WaterSession;
    expect(uncopiedOutings(WEEK, month({ waterSessions: [w({}), w({ practiceId: "a" }), w({ eventId: "e" }), w({ startsAt: at(2026, 12, 14, 7) })] }))).toBe(1);
  });
});

describe("moving", () => {
  const data = month({
    practices: [p("a", 16, { seriesId: "s" })], practiceAudiences: { a: new Set(["u1", "u2", "u3"]) },
    responses: { a: [{ practiceId: "a", userId: "u1", answer: "going", reason: null, checkedInAt: null }, { practiceId: "a", userId: "u2", answer: "cant", reason: null, checkedInAt: null }] },
    waterSessions: [{ id: "ws", clubId: "c-1", practiceId: "a", eventId: null, title: "a", startsAt: at(2026, 12, 16, 6, 30), endsAt: at(2026, 12, 16, 8) } as WaterSession],
    waterBoats: { ws: { boats: 2, rowers: 8, sent: 1 } },
    workouts: [erg({ workoutDate: "2026-12-13" }), erg({ id: "own", practiceId: "a" })],
  });

  it("targetsOnlyWhatCanStillMove", () => {
    expect(moveTarget("a", data, NOW)).toMatchObject({ kind: "practice", answered: 2, rowers: 3, publishedBoats: 1, seriesId: "s" });
    expect(moveTarget("a", data, at(2026, 12, 16, 6, 30))).toBeNull();
    expect(moveTarget("a", data, NOW, new Set(["a"]))).toBeNull();
    expect(moveTarget("a", month({ practices: [p("a", 16, { cancelled: true })] }), NOW)).toBeNull();
    // With no set time it can move until its day is over.
    expect(moveTarget("w", data, NOW)).toMatchObject({ kind: "workout", answered: 0 });
    expect(moveTarget("w", data, at(2026, 12, 14))).toBeNull();
    expect([moveTarget("own", data, NOW), moveTarget("ws", data, NOW), moveTarget("none", data, NOW)]).toEqual([null, null, null]);
  });

  it("saysWhyADayWontDo", () => {
    const t = moveTarget("a", data, NOW)!;
    expect(moveProblem(t, at(2026, 12, 16), NOW)).toBe("Choose another day.");
    expect(moveProblem(t, at(2026, 12, 13), NOW)).toBe("That time has passed. Choose a later day.");
    expect(moveProblem(t, at(2026, 12, 17), NOW)).toBeNull();
    expect(moveProblem(moveTarget("w", data, at(2026, 12, 12))!, at(2026, 12, 12), at(2026, 12, 12, 9))).toBeNull();
  });

  it("saysWhatHappens", () => {
    const t = moveTarget("a", data, NOW)!;
    expect(moveHeading(t, at(2026, 12, 17))).toBe("Move to Thu 17 Dec?");
    expect(moveHeading(t, at(2026, 12, 16))).toBe("Move a");
    expect(moveEffects(t).slice(0, 2)).toEqual([
      "2 rowers have answered. They’ll be asked again.",
      "1 boat is published. The crews stay as they are, so check them once rowers have answered.",
    ]);
    expect(moveEffects({ kind: "practice", answered: 0, publishedBoats: 0 })[0]).toBe("Nobody has answered yet.");
    expect(moveEffects({ kind: "workout", answered: 0, publishedBoats: 0 })).toEqual(["The time stays the same.", "No one is notified."]);
  });
});
