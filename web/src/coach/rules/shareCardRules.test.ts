// Port of Rowing PalsTests/ShareCardRulesTests.swift: the rows on a shared week card (decision 110).
import { describe, expect, it } from "vitest";
import { addDays, weekStart } from "./calendarRules";
import type { ClubEvent, CoachWorkout, Practice, WaterSession, WeekStart, WorkoutAudience, WorkoutPiece } from "./calendarTypes";
import { piecesSummary } from "./workoutRules";
import { link, dateRangeText, pieceDetail, weekRows, workoutAudience, workoutRows, workoutSubheading, type ShareAudience, type ShareEvent } from "./shareCardRules";
import { at, practice, uuid, water } from "./testFixtures";

/** Monday 23 Nov to Monday 30 Nov 2026 (exclusive). */
const week = { start: at(2026, 11, 23), end: at(2026, 11, 30) };

const piece = (o: Partial<WorkoutPiece> = {}): WorkoutPiece => ({ kind: "distance", value: 2000, reps: 3, restMs: 300_000, rateMin: null, rateMax: null, splitMs: null, ...o });

function workout(day: string, o: { audience?: WorkoutAudience; squads?: string[] } = {}): CoachWorkout {
  return { id: uuid(), clubId: uuid(), title: "Steady", workoutDate: day, startTime: "06:30:00", zone: null, testKey: null, pieces: [piece()], audience: o.audience ?? "club", squadIds: o.squads ?? [] };
}

const raceEvent = (firstDay: string, lastDay: string, o: Partial<ShareEvent> = {}): ShareEvent =>
  ({ id: uuid(), clubId: uuid(), kind: "race", name: "Head", firstDay, lastDay, ...o });

function rows(o: { practices?: Practice[]; workouts?: CoachWorkout[]; water?: WaterSession[]; events?: ShareEvent[]; audience?: ShareAudience } = {}) {
  return weekRows({ practices: o.practices ?? [], workouts: o.workouts ?? [], water: o.water ?? [], events: o.events ?? [], audience: o.audience ?? { kind: "club" }, range: week });
}

describe("ShareCardRulesTests", () => {
  it("rowsAreInTimeOrderAndSkipCancelled", () => {
    const result = rows({
      practices: [practice(at(2026, 11, 25, 6, 30), { title: "Land", cancelled: true })],
      workouts: [workout("2026-11-24")],
      water: [water(at(2026, 11, 26, 6, 30), { meetAt: "06:15" })],
    });
    const summary = piecesSummary(workout("2026-11-24").pieces!) ?? "";
    expect(result.map((r) => r.title)).toEqual([`Erg · ${summary}`, "Water"]);
    expect(result[0].dayText).toBe("Tue");
    expect(result[0].timeText).toBe("06:30");
    expect(result[1].detail).toBe("meet 06:15");
  });

  it("workoutDetailJoinsRateAndRest", () => {
    const w = { ...workout("2026-11-24"), startTime: null, pieces: [piece({ rateMin: 20, rateMax: 22 })] };
    const row = rows({ workouts: [w] })[0];
    expect(row.detail).toBe("20–22 · 5:00 rest");
    expect(row.timeText).toBeNull();
  });

  it("squadCardKeepsSquadAndWholeClubSessions", () => {
    const a = uuid(), b = uuid();
    const result = rows({
      practices: [practice(at(2026, 11, 24, 7), { squadIds: [a] }), practice(at(2026, 11, 25, 7), { squadIds: [b] }), practice(at(2026, 11, 26, 7))],
      audience: { kind: "squad", id: a },
    });
    expect(result).toHaveLength(2);
  });

  it("linkedWaterFoldsIntoPracticeRow", () => {
    const p = practice(at(2026, 11, 25, 7));
    const result = rows({ practices: [p], water: [water(p.startsAt, { meetAt: "06:15", practiceId: p.id })] });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(`practice-${p.id}`);
    expect(result[0].detail).toBe("Boathouse · Boats planned · meet 06:15");

    // A practice this audience doesn't see takes its boats with it; a session of its own stays.
    const a = uuid(), b = uuid();
    const forB = practice(at(2026, 11, 25, 7), { squadIds: [b] });
    const hidden = rows({
      practices: [forB], water: [water(forB.startsAt, { practiceId: forB.id }), water(at(2026, 11, 27, 7))], audience: { kind: "squad", id: a },
    });
    expect(hidden.map((r) => r.title)).toEqual(["Water"]);
    expect(hidden[0].id.startsWith("water-")).toBe(true);
  });

  it("standaloneWaterKeepsItsRow", () => {
    const result = rows({ water: [water(at(2026, 11, 27, 7), { meetAt: "06:45" })] });
    expect(result.map((r) => r.title)).toEqual(["Water"]);
    expect(result[0].detail).toBe("meet 06:45");
  });

  it("linkedWaterWithoutMeetTime", () => {
    const p = practice(at(2026, 11, 25, 7));
    const result = rows({ practices: [p], water: [water(p.startsAt, { practiceId: p.id })] });
    expect(result.map((r) => r.detail)).toEqual(["Boathouse · Boats planned"]);
  });

  it("individualWorkoutsAreLeftOut", () => {
    expect(rows({ workouts: [workout("2026-11-24", { audience: "rowers" })] })).toEqual([]);
  });

  it("multiDayEventAppearsOnce", () => {
    const result = rows({ events: [raceEvent("2026-11-28", "2026-11-29", { place: "Putney" })] });
    expect(result).toHaveLength(1);
    expect(result[0].dayText).toBe("Sat");
    expect(result[0].timeText).toBeNull();
    expect(result[0].detail).toBe("Putney");
  });

  it("theMondayAfterTheWeekIsNotOnThisCard", () => {
    const event = raceEvent("2026-11-30", "2026-11-30");
    expect(rows({ workouts: [workout("2026-11-30")], events: [event] })).toEqual([]);
    expect(rows({ practices: [practice(at(2026, 11, 30))] })).toEqual([]);
  });

  it("anEventFromBeforeTheWeekAppearsOnceOnItsFirstDayInRange", () => {
    const result = rows({ events: [raceEvent("2026-11-21", "2026-11-24", { name: "Camp" })] });
    expect(result).toHaveLength(1);
    expect(result[0].dayText).toBe("Mon");
  });

  it("dateRangeFollowsWeekStart", () => {
    const day = at(2026, 11, 24, 12);
    const range = (startsOn: WeekStart) => { const s = weekStart(day, startsOn); return { start: s, end: addDays(s, 7) }; };
    expect(dateRangeText(range("monday"))).toBe("23–29 Nov");
    expect(dateRangeText(range("sunday"))).toBe("22–28 Nov");
    expect(dateRangeText({ start: at(2026, 11, 28), end: at(2026, 12, 5) })).toBe("28 Nov – 4 Dec");
  });

  it("busyWeekKeepsEveryRow", () => {
    const practices = Array.from({ length: 12 }, (_, i) => practice(at(2026, 11, 23 + (i % 7), 6 + i)));
    expect(rows({ practices })).toHaveLength(12);
  });

  it("workoutRowsHaveOnePerPiece", () => {
    const result = workoutRows(workout("2026-11-24"));
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("3 × 2,000 m");
    expect(result[0].detail).toBe("5:00 rest");
    expect(link).toBe("https://rowingpals.com/go");
  });

  it("pieceDetailEndsWithTheRest", () => {
    expect(pieceDetail(piece({ rateMin: 26, rateMax: 28, splitMs: 102_000 }))).toBe("rate 26–28 · split 1:42 · 5:00 rest");
    expect(pieceDetail(piece({ kind: "time", value: 1_200_000, reps: 1, restMs: null }))).toBeNull();
  });

  const dated = (audience: WorkoutAudience, o: { squads?: string[]; zone?: string; testKey?: string } = {}): CoachWorkout => ({
    id: uuid(), clubId: uuid(), title: "Steady", workoutDate: "2026-11-25", startTime: "06:30:00", zone: o.zone ?? null,
    testKey: o.testKey ?? null, pieces: [], audience, squadIds: o.squads ?? [],
  });

  it("workoutSubheadingNamesTheAudienceAndZone", () => {
    const men = uuid(), women = uuid();
    const names = { [men]: "Novice men", [women]: "Novice women" };
    expect(workoutSubheading(dated("squads", { squads: [men], zone: "UT2" }), "Test BC", names)).toBe("Novice men · Wed 25 Nov · 06:30 · UT2");
    expect(workoutSubheading(dated("squads", { squads: [women, men] }), "Test BC", names)).toBe("Novice men, Novice women · Wed 25 Nov · 06:30");
    expect(workoutSubheading(dated("club", { zone: "UT1" }), "Test BC", names)).toBe("Test BC · Wed 25 Nov · 06:30 · UT1");
  });

  it("workoutSubheadingOnATestDayShowsAN", () => {
    expect(workoutSubheading(dated("club", { testKey: "2k" }), "Test BC", {})).toBe("Test BC · Wed 25 Nov · 06:30 · AN");
  });

  it("rowersWorkoutIsNamedByTheClubNotTheRowers", () => {
    expect(workoutAudience(dated("rowers"), "Test BC", {})).toBe("Test BC");
  });

  it("footerText", async () => {
    const { footer } = await import("./shareCardRules");
    expect(footer).toBe("Say if you can make it at rowingpals.com/go");
  });
});
