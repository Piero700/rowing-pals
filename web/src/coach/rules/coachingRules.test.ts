// Every case of Rowing PalsTests/CoachingRulesTests.swift, under the Swift names. (CoachingSnapshotTests only renders
// views to PNGs; the rules it touches, weekStarts, are covered here.)
import { describe, expect, it } from "vitest";
import type { Prediction, TierName } from "../../paceEngine";
import * as R from "./coachingRules";
import type { CoachRower } from "./coachingRules";
import { at, workout } from "./testFixtures";

/** 2026-10-05 is a Monday; weeks start on Monday, the club default (decision 69). */
const day = (dayOfMonth: number, month = 10, hour = 12) => at(2026, month, dayOfMonth, hour);
const monday = "monday" as const;

let next = 0;
function rower(name: string, o: Partial<CoachRower> = {}): CoachRower {
  return {
    id: `r-${++next}`, displayName: name, avatarPath: null, category: "senior", gender: "M", isPrivate: false, isCoach: false,
    squadNames: [], squadIds: [], weekMetres: 0, weekSessions: 0, weeklyTargetM: 40_000, daysSinceSession: 1, twoKBestMs: null,
    prediction: null, flags: [], shortfallM: 0, ...o,
  };
}

/** The smallest engine output the flags read. */
function prediction(o: {
  flags: string[]; twoKByTier: Record<string, number>; spread: number; totalSeconds?: number; rangeSeconds?: number;
}): Prediction {
  return {
    predictedTotalTimeSeconds: o.totalSeconds ?? null,
    predictedTotalTimeRangeSeconds: o.rangeSeconds ?? null,
    flags: o.flags,
    diagnostics: { twoKEquivalentByTier: o.twoKByTier, twoKEquivalentFormatted: null, spreadSeconds: o.spread, tiersRepresented: Object.keys(o.twoKByTier).length, warnings: [] },
  } as unknown as Prediction;
}

const names = (list: CoachRower[]) => list.map((r) => r.displayName);

describe("pro-rata target", () => {
  it("nothingIsDueOnMonday", () => expect(R.proRataTargetM(70_000, day(5), monday)).toBe(0));
  it("eachEndedDayAddsASeventh", () => {
    // Wednesday: Monday and Tuesday have ended.
    expect(R.proRataTargetM(70_000, day(7), monday)).toBe(20_000);
    // Sunday: six days have ended.
    expect(R.proRataTargetM(70_000, day(11, 10, 23), monday)).toBe(60_000);
  });
  it("noTargetIsNeverBehind", () => expect(R.shortfallM(0, 0, day(11), monday)).toBe(0));
  it("behindOnlyWhenUnderTheProRataShare", () => {
    const wednesday = day(7);
    expect(R.shortfallM(12_000, 70_000, wednesday, monday)).toBe(8_000);
    expect(R.shortfallM(20_000, 70_000, wednesday, monday)).toBe(0);
    expect(R.shortfallM(35_000, 70_000, wednesday, monday)).toBe(0);
  });
});

describe("flags", () => {
  it("tenDaysWithoutASessionIsFlagged", () => {
    const flags = R.flags(null, 10, 200, null);
    expect(flags).toEqual([{ type: "noRecentSession", days: 10 }]);
    expect(R.flagChipText(flags[0])).toBe("No erg post in 10 days");
    expect(R.flags(null, 9, 200, null)).toEqual([]);
  });

  it("aNewAccountIsNotFlaggedForItsFirstDays", () => {
    expect(R.flags(null, null, 5, null)).toEqual([]);
    expect(R.flags(null, null, 14, null)).toEqual([{ type: "noRecentSession", days: 14 }]);
    // Older than the window read: the gap is at least the window.
    const lapsed = R.flags(null, null, 400, null);
    expect(lapsed).toEqual([{ type: "noRecentSession", days: null }]);
    expect(R.flagChipText(lapsed[0])).toBe("No erg post in 60+ days");
  });

  it("engineFlagsBecomeCoachFlags", () => {
    const p = prediction({
      flags: ["elevated_recent_effort", "tier_disagreement", "load_estimate_damped"],
      twoKByTier: { AN: 100, AT: 100.4, UT1: 99.8, UT2: 95 },
      spread: 5.4,
    });
    const flags = R.flags(p, 2, 100, 24);
    expect(flags).toEqual([
      { type: "elevatedEffort", percentAbove: 24 },
      { type: "likelyMistagged", logged: "UT2", likely: "UT1", spreadSeconds: 5.4 },
    ]);
    expect(R.flagIsWarning(flags[0])).toBe(true);
    expect(R.flagIsWarning(flags[1])).toBe(false);
    expect(R.flagChipText(flags[1])).toBe("Likely mis-tagged: UT1 logged as UT2");
    expect(R.flagDetailText(flags[0])).toBe("Effort over the last 7 days is 24% above their 4-week average.");
  });
});

describe("likely mis-tag", () => {
  it("theOddZoneOutIsNamedWithTheZoneItWasRowedAt", () => {
    // UT2 sessions read 5 s/500m fast against the others: rowed at UT1 (offset 17, not 22).
    expect(R.likelyMistag({ AN: 100, AT: 100.4, UT1: 99.8, UT2: 95 })).toEqual({ logged: "UT2", likely: "UT1" });
    // AT sessions 4 s slow: rowed easier, at UT1 pace (13 + 4 = 17).
    expect(R.likelyMistag({ AN: 100, AT: 104, UT1: 100.2, UT2: 99.9 })).toEqual({ logged: "AT", likely: "UT1" });
  });

  it("twoZonesOrASmallGapNameNoZone", () => {
    expect(R.likelyMistag({ AN: 100, UT2: 95 })).toBeNull();
    expect(R.likelyMistag({ AN: 100, AT: 100.5, UT2: 99 })).toBeNull();
  });
});

describe("effort and volume", () => {
  it("effortChangeComparesTheWeekWithTheMonth", () => {
    const asOf = day(20);
    const ratings = [
      { day: day(19), rpe: 8 },
      { day: day(16), rpe: 8 },
      { day: day(8), rpe: 5 },
      { day: day(1), rpe: 5 },
      { day: day(1, 9), rpe: 10 }, // outside the 4 weeks
    ];
    // Week 8.0 against month 6.5: 23% higher.
    expect(R.effortChangePercent(ratings, asOf)).toBe(23);
    expect(R.effortChangePercent([], asOf)).toBeNull();
  });

  it("weeklyMetresBucketByMondayWeeks", () => {
    const asOf = day(7); // Wednesday 7 Oct
    const days = [
      { day: day(5), metres: 10_000 }, { day: day(7), metres: 6_000 }, // this week
      { day: day(4), metres: 12_000 }, { day: day(28, 9), metres: 3_000 }, // last week (Mon 28 Sep - Sun 4 Oct)
      { day: day(1, 8), metres: 99_000 }, // older than 8 weeks
    ];
    const weeks = R.weeklyMetres(days, asOf, monday);
    expect(weeks).toHaveLength(8);
    expect(weeks[weeks.length - 1]).toBe(16_000);
    expect(weeks[6]).toBe(15_000);
    expect(weeks.slice(0, -2).every((m) => m === 0)).toBe(true);
  });

  it("zoneMixAddsToOneEasiestFirst", () => {
    const mix = R.zoneMix({ UT2: 6_000, UT1: 3_000, AN: 1_000 });
    expect(mix.map((m) => m.zone)).toEqual<TierName[]>(["UT2", "UT1", "AT", "TR", "AN"]);
    expect(Math.abs(mix.reduce((a, m) => a + m.share, 0) - 1)).toBeLessThan(0.000_001);
    expect(mix[0].share).toBe(0.6);
    expect(R.zoneMix({})).toEqual([]);
  });

  it("wattsFollowConcept2", () => {
    // 2:00.0 /500m is 202.5 W.
    expect(Math.abs((R.watts(120_000) as number) - 202.546)).toBeLessThan(0.01);
    expect(R.watts(0)).toBeNull();
  });

  it("ageCountsWholeYears", () => {
    const born = at(2005, 10, 6);
    expect(R.age(born, day(5))).toBe(20);
    expect(R.age(born, day(6))).toBe(21);
  });

  it("weekStartsEndWithThisWeek", () => {
    const starts = R.weekStarts(8, day(7), monday);
    expect(starts).toHaveLength(8);
    expect(starts[7]).toEqual(at(2026, 10, 5));
    expect(starts[0]).toEqual(at(2026, 8, 17));
  });
});

describe("prediction wording", () => {
  it("predictionShowsTheTimeToTheSecondAndItsRange", () => {
    const p = prediction({ flags: [], twoKByTier: {}, spread: 0, totalSeconds: 439.6, rangeSeconds: 8.7 });
    expect(R.predictionText(p)).toBe("7:20 ±9s");
    expect(R.predictedTime(p)).toBe("7:20");
    expect(R.predictionRange(p)).toBe("±9s");
    const tight = prediction({ flags: [], twoKByTier: {}, spread: 0, totalSeconds: 370.0, rangeSeconds: 0.3 });
    expect(R.predictionRange(tight)).toBe("±1s");
    expect(R.predictionText(null)).toBe("—");
  });
});

describe("the list", () => {
  it("squadFilterKeepsOnlyItsRowers", () => {
    const novices = "squad-novices";
    const list = [rower("Ann", { squadIds: [novices] }), rower("Ben"), rower("Cat", { squadIds: [novices, "other"] })];
    expect(names(R.filtered(list, novices))).toEqual(["Ann", "Cat"]);
    expect(R.filtered(list, null)).toHaveLength(3);
  });

  it("sortsPutTheRowersToLookAtFirst", () => {
    const list = [
      rower("Cat", { shortfallM: 0, daysSinceSession: 1 }),
      rower("ann", { shortfallM: 8_000, daysSinceSession: 12 }),
      rower("Ben", { shortfallM: 20_000, daysSinceSession: null }),
      rower("Dan", { shortfallM: 8_000, daysSinceSession: 3 }),
    ];
    expect(names(R.sorted(list, "behindTarget"))).toEqual(["Ben", "ann", "Dan", "Cat"]);
    expect(names(R.sorted(list, "notLogged"))).toEqual(["Ben", "ann", "Dan", "Cat"]);
    expect(names(R.sorted(list, "name"))).toEqual(["ann", "Ben", "Cat", "Dan"]);
  });

  it("squadSummaryNamesUpToThree", () => {
    expect(R.squadSummary([])).toBe("0 rowers");
    expect(R.squadSummary(["Alice Whitfield"])).toBe("1 rower · Alice Whitfield");
    expect(R.squadSummary(["Dan Okafor", "Tom Ashworth"])).toBe("2 rowers · Dan Okafor and Tom Ashworth");
    expect(R.squadSummary(["Tom", "Dan", "Ann", "Ben", "Cat"])).toBe("5 rowers · Ann, Ben, Cat and 2 more");
  });
});

describe("coach-only accounts and coach rights", () => {
  it("coachOnlyAccountsAreNeverRanked", () => {
    const me = "me", coach = "coach", other = "rower";
    const ids = [me, coach, other];
    expect(R.ranked(ids, new Set([coach]), me, true)).toEqual([me, other]);
    // A coach-only viewer drops out of their own boards too.
    expect(R.ranked(ids, new Set([coach]), me, false)).toEqual([other]);
  });

  it("onlyOwnersAndCoOwnersMakeCoaches", () => {
    expect(R.canMakeCoach("owner")).toBe(true);
    expect(R.canMakeCoach("co_owner")).toBe(true);
    expect(R.canMakeCoach("admin")).toBe(false);
    expect(R.canMakeCoach("member")).toBe(false);
  });
});

describe("more sorts and attendance (decision 62)", () => {
  it("onTargetPutsThoseOnTrackFirst", () => {
    const ahead = rower("Ahead", { weekMetres: 50_000, weekSessions: 4, shortfallM: 0 });
    const list = [rower("Behind", { shortfallM: 9_000 }), rower("Level", { shortfallM: 0 }), ahead];
    expect(names(R.sorted(list, "onTarget"))).toEqual(["Ahead", "Level", "Behind"]);
  });

  it("bestAndWorstGoBy2kWithNoneLast", () => {
    const list = [rower("Slow", { twoKBestMs: 440_000 }), rower("None", { twoKBestMs: null }), rower("Fast", { twoKBestMs: 380_000 })];
    expect(names(R.sorted(list, "bestFirst"))).toEqual(["Fast", "Slow", "None"]);
    expect(names(R.sorted(list, "worstFirst"))).toEqual(["Slow", "Fast", "None"]);
  });

  it("attendanceCountsWorkoutsOnceTheirDayIsOver", () => {
    const ann = "ann", ben = "ben";
    const past = workout(null, "2026-10-12"), alsoPast = workout(null, "2026-10-13"), today = workout(null, "2026-10-14");
    const result = R.attendance(
      [past, alsoPast, today],
      new Map([[past.id, new Set([ann, ben])], [alsoPast.id, new Set([ann, ben])], [today.id, new Set([ann, ben])]]),
      // Ann posted for both past ones and today's; Ben for one past one.
      new Map([[past.id, new Set([ann, ben])], [alsoPast.id, new Set([ann])], [today.id, new Set([ann])]]),
      "2026-08-19", "2026-10-14",
    );
    expect(result.get(ann)).toEqual({ attended: 3, set: 3 });
    // Today's isn't held against Ben until it's over.
    expect(result.get(ben)).toEqual({ attended: 1, set: 2 });
    expect(R.attendanceText(result.get(ben)!)).toBe("50% attendance");
    expect(R.attendancePercent(R.totalAttendance(result.values()))).toBe(80);

    const list = [rower("Ben"), rower("Ann"), rower("Cat")];
    const byId = new Map([[list[0].id, result.get(ben)!], [list[1].id, result.get(ann)!]]);
    expect(names(R.sorted(list, "attendance", byId))).toEqual(["Ann", "Ben", "Cat"]);
  });
});

describe("the iPhone’s words", () => {
  it("sortLabelsAndDetails", () => {
    expect(R.ROSTER_SORTS.map((s) => R.SORT_LABELS[s])).toEqual([
      "Behind target", "On target", "Best to worst", "Worst to best", "Attendance", "Not logged", "Name",
    ]);
    expect(R.SORT_DETAILS.behindTarget).toBe("Furthest behind this week’s target first");
  });

  it("cardWords", () => {
    expect(R.rowerSubtitle({ squadNames: ["Novices"], category: "novice", isCoach: true })).toBe("Novices · Coach");
    expect(R.rowerSubtitle({ squadNames: [], category: "senior", isCoach: false })).toBe("Senior");
    expect(R.km(22_000)).toBe("22.0");
    expect(R.km(45_000, false)).toBe("45");
    expect(R.km(42_500, false)).toBe("42.5");
    expect(R.sessionsText(1)).toBe("1 session");
    expect(R.sessionsText(0)).toBe("0 sessions");
    expect(R.durationMsText(425_200)).toBe("7:05.2");
    expect(R.durationMsText(3_723_000)).toBe("1:02:03");
    expect(R.flagDetailText({ type: "noRecentSession", days: null })).toBe("Nothing logged in the last 60 days.");
  });
});

describe("rounding", () => {
  it("aSmallDropInEffortIsZeroNotMinusZero", () => {
    // Last 7 days average 6.98 against a 6.99 month: -0.14%, which rounds to 0 and must not print as -0.
    const ratings = [{ day: at(2026, 10, 6), rpe: 6.98 }, { day: at(2026, 9, 20), rpe: 7 }];
    const percent = R.effortChangePercent(ratings, at(2026, 10, 7, 12));
    expect(Object.is(percent, 0)).toBe(true);
  });
});
