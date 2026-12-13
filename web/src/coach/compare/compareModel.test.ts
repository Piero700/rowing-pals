import { describe, expect, it } from "vitest";
import type { WorkoutPiece } from "../rules/calendarTypes";
import type { LinkedSegment } from "../rules/workoutRules";
import { domain, localDayOf, predictionDays, sortRows, termPeriod, workoutResult, type CompareRow } from "./compareModel";
import { periodOf } from "./compareRules";

const seg = (o: Partial<LinkedSegment> = {}): LinkedSegment => ({
  sessionDate: "2026-10-01", position: 0, label: "main", distanceM: 2000, timeMs: 410_000, splitMs: 102_500, rate: 27, repDistanceM: null, ...o,
});
const piece = (o: Partial<WorkoutPiece> = {}): WorkoutPiece => ({ kind: "distance", value: 2000, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null, ...o });

describe("compareModel", () => {
  it("predictionDaysAreTheStartEachWeekAndTheEnd", () => {
    const days = predictionDays(periodOf(new Date(2026, 8, 10), new Date(2026, 9, 7)));
    expect(days.map((d) => d.getDate())).toEqual([10, 17, 24, 1, 7]);
    // Across the clocks changing (25 Oct), each is still a local midnight.
    const autumn = predictionDays(periodOf(new Date(2026, 9, 20), new Date(2026, 10, 3)));
    expect(autumn.map((d) => [d.getMonth(), d.getDate(), d.getHours()])).toEqual([[9, 20, 0], [9, 27, 0], [10, 3, 0]]);
    // One day is one prediction.
    expect(predictionDays(periodOf(new Date(2026, 9, 7), new Date(2026, 9, 7)))).toHaveLength(1);
  });

  it("thisTermIsTheTermToTodayOrTheLastStartedTerm", () => {
    const today = new Date(2026, 9, 7, 14);
    const autumn = { id: "a", name: "Michaelmas", startsOn: "2026-09-28", endsOn: "2026-12-12" };
    const summer = { id: "s", name: "Trinity", startsOn: "2026-04-20", endsOn: "2026-06-12" };
    expect(termPeriod([summer, autumn], today)).toEqual({ from: new Date(2026, 8, 28), to: new Date(2026, 9, 7) });
    // Between terms: the last one, to its end.
    expect(termPeriod([summer], today)).toEqual({ from: new Date(2026, 3, 20), to: new Date(2026, 5, 12) });
    expect(termPeriod([], today)).toBeNull();
  });

  it("missingValuesSortLastEitherWayAndTiesGoByName", () => {
    const r = (name: string, twoKSeconds: number | null) => ({ id: name, name, twoKSeconds } as CompareRow);
    const rows = [r("Cy", null), r("Bo", 400), r("Al", null), r("Di", 420), r("Ed", 400)];
    expect(sortRows(rows, "twoK", true).map((x) => x.name)).toEqual(["Bo", "Ed", "Di", "Al", "Cy"]);
    expect(sortRows(rows, "twoK", false).map((x) => x.name)).toEqual(["Di", "Bo", "Ed", "Al", "Cy"]);
  });

  it("aWorkoutsResultIsTotalTimeOverTotalDistanceSoAPyramidIsWeighted", () => {
    // 1,000m at 1:40 then 500m at 1:30: 100 s + 45 s over 1,500 m is 1:36.7, not the plain mean 1:35.
    const pyramid = [piece({ value: 1000 }), piece({ value: 500 })];
    const reps = [seg({ distanceM: 1000, timeMs: 200_000, splitMs: 100_000 }), seg({ position: 1, distanceM: 500, timeMs: 90_000, splitMs: 90_000 })];
    expect(workoutResult({ pieces: pyramid }, reps)).toEqual({ ms: 96_667, rowed: 2, total: 2 });
    // A time piece's metres come from its split: 20:00 at 2:00 is 5,000 m.
    const timed = [piece({ kind: "time", value: 1_200_000 }), piece({ value: 5000 })];
    const both = [seg({ distanceM: 5000, timeMs: 1_200_000, splitMs: 120_000 }), seg({ position: 1, distanceM: 5000, timeMs: 1_000_000, splitMs: 100_000 })];
    expect(workoutResult({ pieces: timed }, both)?.ms).toBe(110_000);
  });

  it("someRepsRowedSaysHowManyOfHowMany", () => {
    const reps = [seg({ splitMs: 102_000 }), seg({ position: 1, splitMs: 104_000 })];
    expect(workoutResult({ pieces: [piece({ reps: 3 })] }, reps)).toEqual({ ms: 103_000, rowed: 2, total: 3 });
    expect(workoutResult({ pieces: [piece({ reps: 3 })] }, [])).toBeNull();
    // Without pieces: the main pieces' time over their metres.
    const steady = [seg({ label: "warmup", distanceM: 2000, timeMs: 600_000 }), seg({ distanceM: 10_000, timeMs: 2_400_000 })];
    expect(workoutResult({ pieces: [] }, steady)).toEqual({ ms: 120_000, rowed: 1, total: 1 });
  });

  it("aPartResultSortsAfterEveryFullResult", () => {
    const r = (name: string, setWorkoutMs: number | null, part: boolean) =>
      ({ id: name, name, setWorkoutMs, setWorkoutPart: part ? { rowed: 2, total: 3 } : null } as CompareRow);
    const rows = [r("Al", 99_000, true), r("Bo", 104_000, false), r("Cy", null, false), r("Di", 101_000, false)];
    expect(sortRows(rows, "setWorkout", true).map((x) => x.name)).toEqual(["Di", "Bo", "Al", "Cy"]);
    expect(sortRows(rows, "setWorkout", false).map((x) => x.name)).toEqual(["Bo", "Di", "Al", "Cy"]);
  });

  it("aTestsDayIsTheLocalDay", () => {
    expect(localDayOf("2026-09-01")).toBe("2026-09-01");
    // 23:30 UTC on 30 Sep is 00:30 on 1 Oct in London (the tests run in Europe/London).
    expect(localDayOf("2026-09-30T23:30:00+00:00")).toBe("2026-10-01");
  });

  it("gettingFasterAlwaysShowsNoChangeAndTheGreenLine", () => {
    const [lo, hi] = domain("improved", [1.2]);
    expect(lo).toBeLessThan(0);
    expect(hi).toBeGreaterThan(1.2);
    expect(domain("attendance", [40, 90])).toEqual([0, 100]);
  });
});
