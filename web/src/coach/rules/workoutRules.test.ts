// The parts of Core/Services/WorkoutRules.swift the share picture needs (Rowing PalsTests/WorkoutRulesTests.swift has the rest).
import { describe, expect, it } from "vitest";
import type { WorkoutPiece } from "./calendarTypes";
import type { CoachWorkout } from "./calendarTypes";
import {
  audienceText, autoTitle, clock, covers, customTitleOf, deltaText, draftDistanceM, draftTimeMs, isOver, pieceDetail, pieceTitle,
  piecesSummary, rateText, restText, rowedReps, savedTitle, section, splitMsOfWatts, splitText, splitTenthsText, status, statuses,
  targetSplitMs, valueText, watts, whenText, zone, type LinkedSegment,
} from "./workoutRules";
import { zoneTargetSplit } from "../../paceEngine";

const piece = (o: Partial<WorkoutPiece> = {}): WorkoutPiece => ({ kind: "distance", value: 2000, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null, ...o });

describe("erg sessionRules (share picture subset)", () => {
  it("valueTextShowsMetresOrMinutes", () => {
    expect(valueText(piece())).toBe("2,000 m");
    expect(valueText(piece({ kind: "time", value: 1_200_000 }))).toBe("20:00");
    expect(valueText(piece({ kind: "time", value: 3_600_000 }))).toBe("60:00");
  });
  it("piecesSummaryJoinsPieces", () => {
    expect(piecesSummary([])).toBeNull();
    expect(piecesSummary([piece({ reps: 3 }), piece({ kind: "time", value: 600_000, reps: 1 })])).toBe("3 × 2,000 m + 1 × 10:00");
  });
  it("rateTextIsABandOrOneRate", () => {
    expect(rateText(piece({ rateMin: 26, rateMax: 28 }))).toBe("26–28");
    expect(rateText(piece({ rateMin: 26, rateMax: 26 }))).toBe("26");
    expect(rateText(piece({ rateMax: 24 }))).toBe("24");
    expect(rateText(piece())).toBeNull();
    expect(rateText([piece(), piece({ rateMin: 18 })])).toBe("18");
  });
  it("restTextIsTheFirstRest", () => {
    expect(restText([piece({ restMs: 0 }), piece({ restMs: 300_000 })])).toBe("5:00");
    expect(restText([piece()])).toBeNull();
  });
  it("splitAndClockText", () => {
    expect(splitText(102_000)).toBe("1:42");
    expect(splitText(125_400)).toBe("2:05.4");
    expect(clock(300_000)).toBe("5:00");
    expect(clock(3_600_000)).toBe("1:00:00");
  });
  it("whenTextHasTheDayAndTime", () => {
    expect(whenText({ workoutDate: "2026-11-25", startTime: "06:30:00" })).toBe("Wed 25 Nov · 06:30");
    expect(whenText({ workoutDate: "2026-11-28", startTime: null })).toBe("Sat 28 Nov");
  });
});

// Copied from Rowing PalsTests/WorkoutRulesTests.swift ("Done, partly, not yet" and "Absent"), same names.
describe("erg sessionRules (rowed reps and status)", () => {
  const segment = (distance: number, timeMs: number, o: { label?: string; position?: number; day?: string; rep?: number | null } = {}): LinkedSegment => ({
    sessionDate: o.day ?? "2026-10-06", position: o.position ?? 0, label: o.label ?? "main", distanceM: distance, timeMs,
    splitMs: Math.trunc(timeMs / (distance / 500)), rate: 27, repDistanceM: o.rep ?? null,
  });
  const threeByTwoK = [piece({ reps: 3, restMs: 300_000 })];

  it("noLinkedSessionIsNotYet", () => {
    expect(status(threeByTwoK, [], false)).toEqual({ kind: "notYet" });
  });
  it("everyRepRowedIsDone", () => {
    const segments = [0, 1, 2].map((i) => segment(2000, 410_000, { position: i }));
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "done" });
  });
  it("notCompletingTheWholeWorkoutIsPartly", () => {
    const segments = [0, 1].map((i) => segment(2000, 410_000, { position: i }));
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "partly", completed: 2, total: 3 });
    // A rep cut short doesn't count.
    const short = [segment(2000, 410_000), segment(2000, 410_000, { position: 1 }), segment(1500, 300_000, { position: 2 })];
    expect(status(threeByTwoK, short, true)).toEqual({ kind: "partly", completed: 2, total: 3 });
  });
  it("aWorkoutWithoutPiecesIsDoneByAnyLinkedSession", () => {
    expect(status([], [segment(5000, 1_300_000)], true)).toEqual({ kind: "done" });
  });
  it("warmUpsAndCoolDownsNeverCount", () => {
    const segments = [
      segment(2000, 520_000, { label: "warmup", position: 0 }),
      segment(2000, 410_000, { position: 1 }),
      segment(2000, 520_000, { label: "cooldown", position: 2 }),
    ];
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "partly", completed: 1, total: 3 });
  });
  it("anIntervalPhotoCountsAsItsReps", () => {
    // One photo of 3 × 2,000m with a rep distance.
    const segments = [segment(6000, 1_230_000, { rep: 2000 })];
    expect(status(threeByTwoK, segments, true)).toEqual({ kind: "done" });
    expect(rowedReps(threeByTwoK, segments).filter((r) => r !== null)).toHaveLength(3);
  });
  it("monitorRoundingStillCompletesARep", () => {
    // A 2,000m piece read as 1,985m (within 1%) and a 20:00 piece stopped at 19:58.
    expect(covers(segment(1985, 410_000), { kind: "distance", value: 2000 })).toBe(true);
    expect(covers(segment(1900, 400_000), { kind: "distance", value: 2000 })).toBe(false);
    expect(covers(segment(5200, 1_198_000), { kind: "time", value: 1_200_000 })).toBe(true);
  });
  it("linkedPiecesFillRepsInTheOrderTheyWereRowed", () => {
    const pieces = [piece({ reps: 1 }), piece({ value: 500, reps: 2 })];
    const segments = [segment(500, 95_000, { position: 2 }), segment(2000, 410_000, { position: 0 }), segment(500, 96_000, { position: 3 })];
    expect(rowedReps(pieces, segments).map((r) => r?.splitMs)).toEqual([102_500, 95_000, 96_000]);
  });
  it("nothingLinkedAfterTheDayIsAbsent", () => {
    expect(status(threeByTwoK, [], false, true)).toEqual({ kind: "absent" });
    expect(status(threeByTwoK, [], false, false)).toEqual({ kind: "notYet" });
    // Something linked is never absent, even once the day is over.
    const two = [segment(2000, 420_000), segment(2000, 420_000, { position: 1 })];
    expect(status(threeByTwoK, two, true, true)).toEqual({ kind: "partly", completed: 2, total: 3 });
  });
});

// Copied from Rowing PalsTests/WorkoutRulesTests.swift ("Targets", "Wording", "Absent, and the day it's for", decision 58).
describe("erg sessionRules (targets, wording, days)", () => {
  const workout = (o: Partial<CoachWorkout> = {}): CoachWorkout => ({
    id: "w-1", clubId: "c-1", title: "x", workoutDate: "2026-10-06", startTime: "06:30:00", zone: null, testKey: null, pieces: [], audience: "club", ...o,
  });
  const segment = (distance: number, timeMs: number, o: { position?: number; day?: string } = {}): LinkedSegment => ({
    sessionDate: o.day ?? "2026-10-06", position: o.position ?? 0, label: "main", distanceM: distance, timeMs,
    splitMs: Math.trunc(timeMs / (distance / 500)), rate: 27, repDistanceM: null,
  });
  const threeByTwoK = [piece({ reps: 3, restMs: 300_000 })];

  it("theCoachsSplitIsEveryonesTarget", () => {
    expect(targetSplitMs(piece({ splitMs: 102_000 }), "AT", 110)).toBe(102_000);
  });
  it("withoutOneEachRowerGetsTheirOwnFromTheirPredictedTwoK", () => {
    const long = piece({ value: 16000 });
    // UT2 at its own reference distance: the 2k split plus 22 s.
    expect(targetSplitMs(long, "UT2", 105)).toBe(127_000);
    const faster = targetSplitMs(piece(), "AT", 100)!;
    const slower = targetSplitMs(piece(), "AT", 115)!;
    expect(slower - faster).toBe(15_000);
    expect(targetSplitMs(long, "UT2", null)).toBeNull();
  });
  it("aTimePieceFindsItsOwnDistance", () => {
    // 60 minutes of UT2 for a 1:45 2k: about 14 km, so close to the 16 km target.
    const target = targetSplitMs(piece({ kind: "time", value: 3_600_000 }), "UT2", 105)!;
    const expected = zoneTargetSplit(105, "UT2", (3600 * 500) / (target / 1000));
    expect(Math.abs(target / 1000 - expected)).toBeLessThan(0.1);
  });
  it("aTestDayIsRowedAllOut", () => {
    expect(zone(workout({ title: "2k test", zone: "UT2", testKey: "2k" }))).toBe("AN");
    expect(zone(workout({ zone: "AT" }))).toBe("AT");
    expect(zone(workout())).toBe("UT2");
  });
  it("piecesReadAsTheCanvasWritesThem", () => {
    const p = piece({ reps: 3, restMs: 300_000, rateMin: 26, rateMax: 28, splitMs: 102_000 });
    expect(pieceTitle(p)).toBe("3 × 2,000 m");
    expect(pieceDetail(p)).toBe("Rest 5:00 · rate 26–28 · split 1:42");
    expect(pieceDetail(piece())).toBeNull();
    expect(piecesSummary([piece({ kind: "time", value: 3_600_000 })])).toBe("1 × 60:00");
    expect(deltaText(112_800, 113_000)).toBe("−0.2");
    expect(deltaText(113_400, 113_000)).toBe("+0.4");
    // Halves go away from zero, as Swift's .rounded() does.
    expect(deltaText(112_950, 113_000)).toBe("−0.1");
    expect(deltaText(112_750, 113_000)).toBe("−0.3");
    expect(deltaText(113_050, 113_000)).toBe("+0.1");
    expect(splitText(125_000)).toBe("2:05");
    expect(splitTenthsText(102_000)).toBe("1:42.0");
  });
  it("workoutsSortIntoTodayUpcomingAndPast", () => {
    expect(section(workout({ workoutDate: "2026-10-06" }), "2026-10-06")).toBe("today");
    expect(section(workout({ workoutDate: "2026-10-07" }), "2026-10-06")).toBe("upcoming");
    expect(section(workout({ workoutDate: "2026-09-30" }), "2026-10-06")).toBe("past");
    expect(whenText(workout())).toBe("Tue 6 Oct · 06:30");
  });
  it("audienceWordingNamesSquadsAndRowers", () => {
    const squads = workout({ testKey: "2k", audience: "squads", squadIds: ["a", "b"] });
    expect(audienceText(squads, { a: "Senior women", b: "Senior men" }, {})).toBe("Senior men, Senior women · test day");
    const rowers = workout({ audience: "rowers", rowerIds: ["a", "b", "c"] });
    expect(audienceText(rowers, {}, { a: "Tom", b: "Ann" })).toBe("Ann and Tom");
    expect(audienceText(workout({ audience: "rowers", rowerIds: ["a", "b", "c"] }), {}, { a: "Tom", b: "Ann", c: "Zoe" })).toBe("Ann and 2 more");
    expect(audienceText(workout({ audience: "rowers" }), {}, {})).toBe("Rowers");
    expect(audienceText(workout({ audience: "squads" }), {}, {})).toBe("Squads");
    expect(audienceText(workout(), {}, {})).toBe("Whole club");
  });
  it("aWorkoutIsOverOnceItsDayHasGone", () => {
    const w = workout({ workoutDate: "2026-10-13" });
    expect(isOver(w, "2026-10-14")).toBe(true);
    expect(isOver(w, "2026-10-13")).toBe(false);
    expect(isOver(w, "2026-10-12")).toBe(false);
  });
  it("statusesMarkTheAudienceAbsentAfterTheDay", () => {
    const w = workout({ workoutDate: "2026-10-13", pieces: threeByTwoK });
    const session = {
      userId: "rower", workoutId: w.id,
      segments: [0, 1, 2].map((i) => segment(2000, 420_000, { position: i, day: "2026-10-13" })),
    };
    const next = statuses(w, ["rower", "other"], [session], "2026-10-14");
    expect(next.get("rower")).toEqual({ kind: "done" });
    expect(next.get("other")).toEqual({ kind: "absent" });
    const same = statuses(w, ["rower", "other"], [session], "2026-10-13");
    expect(same.get("other")).toEqual({ kind: "notYet" });
  });
  it("aSplitAndADistanceGiveTheTime", () => {
    expect(draftTimeMs(105_000, 2000)).toBe(420_000);
    expect(draftTimeMs(100_300, 1000)).toBe(200_600);
    expect(draftTimeMs(0, 2000)).toBe(0);
  });
  it("aSplitAndATimeGiveTheDistance", () => {
    expect(draftDistanceM(1_800_000, 120_000)).toBe(7500);
    expect(draftDistanceM(400_000, 100_000)).toBe(2000);
    expect(draftDistanceM(0, 100_000)).toBe(0);
  });
  it("wattsTurnIntoASplitAndBack", () => {
    // Concept2's own table: 2:00.0 is 203 W; 1:40.0 is 350 W.
    expect(watts(120_000)).toBe(203);
    expect(watts(100_000)).toBe(350);
    expect(splitMsOfWatts(350)).toBe(100_000);
    // 2:00.0 is 202.5 W, shown as 203; exactly 203 W is a shade quicker.
    expect(splitMsOfWatts(203)).toBe(119_900);
    expect(splitMsOfWatts(0)).toBeNull();
  });
  it("autoTitleIsWrittenFromThePiecesOrTheTest", () => {
    expect(autoTitle([piece({ reps: 4, value: 500 })])).toBe("4 × 500m");
    expect(autoTitle([], { label: "2k" })).toBe("2k test");
    expect(autoTitle([piece()], { label: "2k" })).toBe("1 × 2,000m");
    expect(autoTitle([])).toBe("");
    expect(savedTitle("  ", "4 × 500m")).toBe("4 × 500m");
    expect(savedTitle(" Hills ", "4 × 500m")).toBe("Hills");
    expect(customTitleOf({ title: "1 × 2,000m", pieces: [piece()] })).toBe("");
    expect(customTitleOf({ title: "Hills", pieces: [piece()] })).toBe("Hills");
  });
});
