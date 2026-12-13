import { describe, expect, it } from "vitest";
import * as PracticeFold from "./practiceFold";
import { at, practice as makePractice, water as makeWater, workout } from "./testFixtures";

// Boats planned for a practice are drawn inside it, not as a second calendar item (decision 123).
const practice = (cancelled = false) => makePractice(at(2026, 12, 16, 6), { cancelled, minutes: 120, title: "Water", place: null });
const water = (p: ReturnType<typeof practice> | null, hour = 6) => makeWater(at(2026, 12, 16, hour), { practiceId: p?.id ?? null });

describe("practice fold", () => {
  it("linkedSessionBelongsToPractice", () => {
    const p = practice();
    const session = water(p);
    expect(PracticeFold.owner(session, [p])).toEqual(p);
    expect(PracticeFold.standalone([session], [p])).toEqual([]);
    expect(PracticeFold.sessions(p, [session])).toEqual([session]);
  });

  it("unlinkedSessionIsStandalone", () => {
    const p = practice();
    const session = water(null);
    expect(PracticeFold.owner(session, [p])).toBeNull();
    expect(PracticeFold.standalone([session], [p])).toEqual([session]);
    expect(PracticeFold.sessions(p, [session])).toEqual([]);
  });

  it("cancelledPracticeLeavesWaterStandalone", () => {
    const p = practice(true);
    const session = water(p);
    expect(PracticeFold.owner(session, [p])).toBeNull();
    expect(PracticeFold.standalone([session], [p])).toEqual([session]);
    expect(PracticeFold.sessions(p, [session])).toEqual([]);
  });

  it("practiceOutsideLoadedListLeavesWaterStandalone", () => {
    const session = water(practice());
    expect(PracticeFold.standalone([session], [practice()])).toEqual([session]);
  });

  it("twoSessionsBothFold", () => {
    const p = practice();
    const later = water(p, 7);
    const earlier = water(p, 6);
    expect(PracticeFold.sessions(p, [later, earlier])).toEqual([earlier, later]);
    expect(PracticeFold.standalone([later, earlier], [p])).toEqual([]);
  });

  it("workoutInsideTimeFolds", () => {
    const inside = workout("07:30:00");
    const untimed = workout(null);
    expect(PracticeFold.workoutsInside(practice(), [inside, untimed])).toEqual([inside]);
  });

  it("workoutAtEndTimeDoesNot", () => {
    const atEnd = workout("08:00:00");
    const atStart = workout("06:00:00");
    expect(PracticeFold.workoutsInside(practice(), [atEnd, atStart])).toEqual([atStart]);
  });
});
