import { describe, expect, it } from "vitest";
import { at, event, practice, water, workout } from "../../rules/testFixtures";
import type { CalendarEvent, MonthData } from "../calendarTypes";
import { sessionsOnDay } from "./weekAgenda";

const empty = (): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: { s1: "Senior men", s2: "Novices" },
});
const DAY = at(2026, 12, 16);
const START = at(2026, 12, 16, 7);
const BEFORE = at(2026, 12, 15, 9);
const state = (m: MonthData, now = BEFORE, marked: ReadonlySet<string> | null = new Set()) => sessionsOnDay(DAY, m, [], { now, marked })[0].state;

describe("a card's one state", () => {
  it("anOutingSaysHowItsBoatsStand", () => {
    const p = practice(START, { title: "Morning", activity: "water" });
    const w = water(START, { practiceId: p.id });
    const m = { ...empty(), practices: [p], waterSessions: [w] };
    const boats = (n: number, sent: number) => ({ ...m, waterBoats: { [w.id]: { boats: n, rowers: n, sent } } });
    expect(state({ ...empty(), practices: [p] })).toEqual({ text: "No boats", tone: "todo" });
    expect(state(m)).toEqual({ text: "No boats", tone: "todo" });
    expect(state(boats(2, 0))).toEqual({ text: "0 of 2 boats published", tone: "todo" });
    expect(state(boats(2, 1))).toEqual({ text: "1 of 2 boats published", tone: "todo" });
    expect(state(boats(2, 2))).toEqual({ text: "Boats published", tone: "done" });
  });

  it("boatsAcrossTwoOutingsOfOneSessionAreAddedUp", () => {
    const p = practice(START);
    const a = water(START, { practiceId: p.id });
    const b = water(START, { practiceId: p.id });
    expect(state({ ...empty(), practices: [p], waterSessions: [a, b], waterBoats: { [a.id]: { boats: 1, rowers: 4, sent: 1 }, [b.id]: { boats: 2, rowers: 4, sent: 0 } } })?.text).toBe("1 of 3 boats published");
  });

  it("aGymOrErgSessionWithAPlanSaysPlanSetAndOneWithoutSaysNothing", () => {
    const gym = practice(START, { kind: "weights", title: "Gym" });
    expect(state({ ...empty(), practices: [gym] })).toBeNull();
    expect(state({ ...empty(), practices: [{ ...gym, plan: [{ type: "exercise", name: "Squat", sets: 3, reps: 5, unit: "reps", load: null, note: null }] }] })?.text).toBe("Plan set");
    const erg = practice(START, { title: "Erg" });
    expect(state({ ...empty(), practices: [erg] })).toBeNull();
    expect(state({ ...empty(), practices: [erg], workouts: [{ ...workout(null), practiceId: erg.id }] })?.text).toBe("Plan set");
  });

  it("fromTwoHoursAfterTheEndTheRegisterIsTheState", () => {
    const p = practice(START);
    const m = { ...empty(), practices: [p] };
    expect(state(m, at(2026, 12, 16, 10, 29))?.text).toBe("No boats");
    expect(state(m, at(2026, 12, 16, 10, 30))).toEqual({ text: "Register not taken", tone: "todo" });
    expect(state(m, at(2026, 12, 16, 10, 30), new Set([p.id]))).toEqual({ text: "Register taken", tone: "done" });
    // Taken on the bank, before the session is over.
    expect(state(m, at(2026, 12, 16, 7, 10), new Set([p.id]))?.text).toBe("Register taken");
    // Nothing is claimed while the registers aren't known.
    expect(state(m, at(2026, 12, 16, 12), null)).toBeNull();
  });

  it("aRaceThatAsksSaysSoUntilItIsOver", () => {
    const race: CalendarEvent = { ...event("2026-12-16"), place: null, note: null, asksAvailability: true, squadIds: [] };
    expect(state({ ...empty(), events: [race] })?.text).toBe("Asks who can race");
    expect(state({ ...empty(), events: [{ ...race, kind: "event" }] })?.text).toBe("Asks who can come");
    expect(state({ ...empty(), events: [{ ...race, asksAvailability: false }] })).toBeNull();
    expect(state({ ...empty(), events: [race] }, at(2026, 12, 17, 8))).toBeNull();
  });

  it("aCancelledSessionHasNoState", () => {
    expect(state({ ...empty(), practices: [practice(START, { cancelled: true })] })).toBeNull();
  });
});

describe("what a card says about who it is for", () => {
  it("squadsAudienceAndLook", () => {
    const p = practice(START, { title: "Session", activity: "erg", squadIds: ["s2", "s1"] });
    const m = { ...empty(), practices: [p], practiceAudiences: { [p.id]: new Set(["a", "b", "c"]) } };
    expect(sessionsOnDay(DAY, m)[0]).toMatchObject({ look: "erg", squads: "Novices, Senior men", audience: 3 });
    expect(sessionsOnDay(DAY, { ...empty(), practices: [practice(START, { activity: "water", title: "Early" })] })[0]).toMatchObject({ look: "outing", squads: "Whole club" });
  });

  it("anErgSessionOnItsOwnSaysItsSquads", () => {
    const w = { ...workout("18:00"), audience: "squads" as const, squadIds: ["s1"], pieces: [{ kind: "distance" as const, value: 2000, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null }] };
    expect(sessionsOnDay(DAY, { ...empty(), workouts: [w] })[0]).toMatchObject({ look: "erg", squads: "Senior men", state: { text: "Plan set" } });
    expect(sessionsOnDay(DAY, { ...empty(), workouts: [{ ...w, audience: "rowers", rowerIds: ["a", "b"] }] })[0].squads).toBe("2 rowers");
  });

  it("aPlanLinkedToItsSessionIsNotASecondCardWhateverItsTime", () => {
    const p = practice(START);
    expect(sessionsOnDay(DAY, { ...empty(), practices: [p], workouts: [{ ...workout("19:00"), practiceId: p.id }] })).toHaveLength(1);
  });
});
