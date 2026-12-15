import { describe, expect, it } from "vitest";
import { makeSessionInput } from "../../paceEngine";
import type { Prediction } from "../../paceEngine/prediction";
import type { AttendanceMark } from "../rules/calendarTypes";
import { at, practice } from "../rules/testFixtures";
import { NEEDS } from "../tokens";
import { attendanceOver } from "../rules/coachingRules";
import {
  QUADRANT_NAMES, attendanceIn, changeText, improved, improvedBreakdown, improvedCell, improvedTone, lastSetWorkout,
  lastWeeks, quadrant, volumeIn, type Period,
} from "./compareRules";

/** A prediction whose 2k split is `split` s/500m. */
const pred = (split: number, confidenceScore = "High") =>
  ({ confidenceScore, predictedTotalTimeSeconds: split * 4 }) as unknown as Prediction;

const period: Period = { from: at(2026, 11, 16), to: at(2026, 12, 13) }; // 28 days: 14 early, 14 late
const piece = (day: number, month: number, distanceM: number, splitS: number, extra = {}) =>
  makeSessionInput({ id: `${month}-${day}-${distanceM}`, date: at(2026, month, day), distanceM, tag: "AN", splitS, timeS: (splitS * distanceM) / 500, repDistanceM: distanceM, ...extra });

describe("2k trend", () => {
  it("improvedBlankWhenEitherEndMissing", () => {
    expect(improved(null, pred(104))).toBeNull();
    expect(improved(pred(104), null)).toBeNull();
    expect(improved(pred(105, "Insufficient Data"), pred(104))).toBeNull();
    expect(improved(pred(105), pred(104, "Insufficient Data"))).toBeNull();
    expect(improved(pred(105), pred(104, "Population Estimate"))).toBeNull();
    expect(improved(null, null)).toBeNull();
    expect(improvedTone(null)).toBe("none");
  });

  it("improvedNegativeIsFaster", () => {
    const v = improved(pred(105.0), pred(104.2));
    expect(v).toBe(-0.8);
    expect(improvedTone(v)).toBe("faster");
    expect(changeText(v!)).toBe("−0.8 s");
  });

  it("halvesRoundAwayFromZero", () => {
    expect(improved(pred(105.0), pred(104.75))).toBe(-0.3);
    expect(improvedTone(improved(pred(105.0), pred(104.75)))).toBe("faster");
    expect(improved(pred(105.0), pred(105.25))).toBe(0.3);
  });

  it("quadrantAndShownCellAgreeAtMinusPointThree", () => {
    expect(quadrant(0.9, -0.25)).toBe("comingFaster");
    expect(changeText(-0.25)).toBe("\u22120.3 s");
    expect(quadrant(0.9, -0.24)).toBe("comingNotFaster");
    expect(changeText(-0.24)).toBe("\u22120.2 s");
  });

  it("aPredictionForAnotherDistanceIsNotAnImproved", () => {
    const other = { ...pred(105), targetDistanceM: 5000 } as Prediction;
    expect(improved(other, pred(104))).toBeNull();
  });

  it("improvedToneThresholds", () => {
    expect(improvedTone(-0.3)).toBe("faster");
    expect(improvedTone(-0.2)).toBe("notFaster");
    expect(improvedTone(0.4)).toBe("notFaster");
    expect(changeText(0.4)).toBe("+0.4 s");
  });

  it("coxRowsSayCox", () => {
    expect(improvedCell({ isCox: true, hasErgPosts: false, improved: null })).toBe("Cox");
    expect(improvedCell({ isCox: true, hasErgPosts: true, improved: -1 })).toBe("Cox");
  });

  it("noErgPostsNeverBlank", () => {
    expect(improvedCell({ isCox: false, hasErgPosts: false, improved: null })).toBe("No erg posts");
    expect(improvedCell({ isCox: false, hasErgPosts: true, improved: null })).toBe("—");
    expect(improvedCell({ isCox: false, hasErgPosts: true, improved: -0.8 })).toBe("−0.8 s");
  });
});

describe("quadrants", () => {
  it("quadrantNames", () => {
    expect(quadrant(0.9, -0.5)).toBe("comingFaster");
    expect(quadrant(0.4, -0.5)).toBe("fasterMissing");
    expect(quadrant(0.9, 0.2)).toBe("comingNotFaster");
    expect(quadrant(0.4, 0.2)).toBe("push");
    expect(QUADRANT_NAMES).toEqual({
      comingFaster: "Attending, 2k coming down",
      fasterMissing: "2k coming down, attendance low",
      comingNotFaster: "Attending, 2k not coming down",
      push: "Attendance low, 2k not coming down",
    });
  });

  it("quadrantSplitsAtTheSameLinesAsNeedsYou", () => {
    expect(quadrant(NEEDS.attendanceBelow, NEEDS.fasterBy)).toBe("comingFaster");
    expect(quadrant(NEEDS.attendanceBelow - 0.01, NEEDS.fasterBy + 0.1)).toBe("push");
  });
});

describe("breakdown", () => {
  it("breakdownPairsSameDistance", () => {
    const history = [
      piece(18, 11, 2000, 108.0), piece(20, 11, 2000, 107.0), // early best 107.0
      piece(8, 12, 2000, 105.0), piece(10, 12, 2000, 104.0), // late best 104.0
      piece(19, 11, 5000, 112.0), // 5k rowed only early: left out
      piece(9, 12, 1800, 120, { timeS: 1800 }), piece(17, 11, 1800, 120.4, { timeS: 1800 }),
    ];
    const result = improvedBreakdown(history, period);
    expect(result).toContainEqual({ label: "2k", change: -3.0 });
    expect(result.find((r) => r.label === "5k")).toBeUndefined();
    expect(result.find((r) => r.label === "30′")).toEqual({ label: "30′", change: -0.4 });
  });

  it("breakdownIgnoresVolumeIntervalsAndOutsideThePeriod", () => {
    const history = [
      piece(18, 11, 2000, 107.0), piece(10, 12, 2000, 104.0),
      piece(18, 11, 2000, 90, { volumeOnly: true }),
      piece(10, 12, 2000, 90, { repDistanceM: 500 }),
      piece(1, 11, 2000, 80), piece(20, 12, 2000, 80),
    ];
    expect(improvedBreakdown(history, period)).toEqual([{ label: "2k", change: -3.0 }]);
  });

  it("breakdownOrdersByDistanceThenTimed", () => {
    const history = [
      piece(18, 11, 5000, 110), piece(10, 12, 5000, 109),
      piece(18, 11, 1800, 120, { timeS: 1800 }), piece(10, 12, 1800, 121, { timeS: 1800 }),
      piece(18, 11, 2000, 107), piece(10, 12, 2000, 106),
    ];
    expect(improvedBreakdown(history, period).map((r) => r.label)).toEqual(["2k", "5k", "30′"]);
    expect(improvedBreakdown(history, period)[2].change).toBe(1.0);
  });

  it("aOneKilometreInExactlyFourMinutesStaysOneK", () => {
    const history = [
      piece(18, 11, 1000, 120, { timeS: 240 }), piece(10, 12, 1000, 119, { timeS: 240 }),
    ];
    expect(improvedBreakdown(history, period)).toEqual([{ label: "1k", change: -1.0 }]);
  });

  it("breakdownEmptyWithNothingInBothHalves", () => {
    expect(improvedBreakdown([], period)).toEqual([]);
    expect(improvedBreakdown([piece(18, 11, 2000, 107)], period)).toEqual([]);
  });
});

describe("attendance, volume, last set erg session", () => {
  const mark = (practiceId: string, userId: string, m: AttendanceMark["mark"]): AttendanceMark =>
    ({ practiceId, userId, mark: m, setBy: null, setAt: at(2026, 12, 14) });

  const now = at(2026, 12, 14, 12);
  const none = { workouts: [], audiences: new Map(), posted: new Map() };

  it("attendanceInCountsStartedUncancelledPracticesInThePeriodOnly", () => {
    const inside = practice(at(2026, 12, 1, 6, 30));
    const edge = practice(at(2026, 12, 13, 18, 0)); // last day of the period, evening
    const before = practice(at(2026, 11, 15, 6, 30));
    const cancelled = practice(at(2026, 12, 2, 6, 30), { cancelled: true });
    const marks = [
      mark(inside.id, "a", "present"), mark(edge.id, "a", "absent"), mark(before.id, "a", "present"),
      mark(cancelled.id, "a", "present"), mark(inside.id, "b", "present"),
    ];
    const t = attendanceIn(period, { ...none, practices: [inside, edge, before, cancelled], marks }, "a", now);
    expect(t).toEqual({ attended: 1, set: 2 });
  });

  it("attendanceInLeavesOutExcusedAndCountsLate", () => {
    const p = practice(at(2026, 12, 1, 6, 30));
    expect(attendanceIn(period, { ...none, practices: [p], marks: [mark(p.id, "a", "excused")] }, "a", now)).toEqual({ attended: 0, set: 0 });
    expect(attendanceIn(period, { ...none, practices: [p], marks: [mark(p.id, "a", "late")] }, "a", now)).toEqual({ attended: 1, set: 1 });
  });

  it("attendanceInLeavesOutPracticesNotYetStarted", () => {
    const later = practice(at(2026, 12, 13, 20, 0));
    const early = at(2026, 12, 13, 12);
    expect(attendanceIn(period, { ...none, practices: [later], marks: [mark(later.id, "a", "absent")] }, "a", early)).toEqual({ attended: 0, set: 0 });
  });

  it("attendanceInIncludesSetWorkoutsAsTheRowersPageDoes", () => {
    const p = practice(at(2026, 12, 1, 6, 30));
    const input = {
      workouts: [{ id: "w1", workoutDate: "2026-12-05" }, { id: "w2", workoutDate: "2026-12-06" }],
      audiences: new Map([["w1", new Set(["a"])], ["w2", new Set(["a"])]]),
      posted: new Map([["w1", new Set(["a"])]]),
      practices: [p], marks: [mark(p.id, "a", "present")],
    };
    expect(attendanceIn(period, input, "a", now)).toEqual({ attended: 2, set: 3 });
  });

  it("aPeriodEndingInTheFutureDoesNotCountAnUnpostedFutureWorkout", () => {
    const future: Period = { from: at(2026, 12, 7), to: at(2026, 12, 20) };
    const input = {
      workouts: [{ id: "w1", workoutDate: "2026-12-10" }, { id: "w2", workoutDate: "2026-12-16" }],
      audiences: new Map([["w1", new Set(["a"])], ["w2", new Set(["a"])]]), posted: new Map<string, Set<string>>(),
      practices: [], marks: [],
    };
    expect(attendanceIn(future, input, "a", now)).toEqual({ attended: 0, set: 1 });
  });

  it("aPastPeriodCountsAnUnpostedWorkoutOnItsLastDayAsMissed", () => {
    const input = {
      workouts: [{ id: "w1", workoutDate: "2026-12-13" }, { id: "w2", workoutDate: "2026-12-14" }],
      audiences: new Map([["w1", new Set(["a"])], ["w2", new Set(["a"])]]), posted: new Map<string, Set<string>>(),
      practices: [], marks: [],
    };
    // Now is the 14th, so the 13th is over; the 14th is after the period and trimmed.
    expect(attendanceIn(period, input, "a", now)).toEqual({ attended: 0, set: 1 });
    // And in a period that ended well before now.
    expect(attendanceIn(period, input, "a", at(2027, 1, 20))).toEqual({ attended: 0, set: 1 });
  });

  it("samePercentageThroughTheRowerPageAndCompare", () => {
    const p1 = practice(at(2026, 12, 1, 6, 30)), p2 = practice(at(2026, 12, 3, 6, 30));
    const input = {
      workouts: [{ id: "w1", workoutDate: "2026-12-05" }],
      audiences: new Map([["w1", new Set(["a"])]]), posted: new Map<string, Set<string>>(),
      practices: [p1, p2], marks: [mark(p1.id, "a", "present"), mark(p2.id, "a", "late")],
    };
    const page = attendanceOver({ ...input, since: "2026-11-16", today: "2026-12-13", now }).get("a")!;
    const compare = attendanceIn(period, input, "a", now);
    expect(compare).toEqual(page);
    expect(compare.attended / compare.set).toBe(page.attended / page.set);
  });

  it("volumeInSumsTheRowersDaysInThePeriod", () => {
    const totals = [
      { user_id: "a", day: "2026-11-16", distance_m: 6000, session_count: 1 },
      { user_id: "a", day: "2026-12-13", distance_m: 4000, session_count: 1 },
      { user_id: "a", day: "2026-11-15", distance_m: 9000, session_count: 1 },
      { user_id: "a", day: "2026-12-14", distance_m: 9000, session_count: 1 },
      { user_id: "b", day: "2026-12-01", distance_m: 9000, session_count: 1 },
    ];
    expect(volumeIn(period, totals, "a")).toBe(10000);
    expect(volumeIn(period, totals, "nobody")).toBe(0);
  });

  it("lastSetWorkoutIsTheLatestInThePeriod", () => {
    const r = (id: string, workoutDate: string) => ({ workoutId: id, title: id, workoutDate, averageSplitMs: 110_000, targetSplitMs: 112_000 });
    expect(lastSetWorkout(period, [r("a", "2026-11-20"), r("c", "2026-12-20"), r("b", "2026-12-10")])?.workoutId).toBe("b");
    expect(lastSetWorkout(period, [r("c", "2026-12-20")])).toBeNull();
    expect(lastSetWorkout(period, [])).toBeNull();
  });

  it("lastWeeksIsTwentyEightLocalDaysIncludingToday", () => {
    const p = lastWeeks(4, at(2026, 12, 13, 15, 40));
    expect(p.from).toEqual(at(2026, 11, 16));
    expect(p.to).toEqual(at(2026, 12, 13));
  });
});
