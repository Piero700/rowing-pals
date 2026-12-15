import { describe, expect, it } from "vitest";
import type { SquadPredictions } from "../predictions/computePredictions";
import { ASOF, ann, ben, prediction, rosterData } from "../rowers/rowersFixtures";
import type { ClubMember } from "../rules/calendarTypes";
import { compareRows, datesPeriod, freeSlot, lineDays, localDayOf, overTime, periodName, predictionDays, termPeriod, weeklyDays, weeksPeriod } from "./compareModel";
import { periodOf } from "./compareRules";

const today = new Date(2026, 9, 7);
const texts = (days: Date[]) => days.map((d) => `${d.getDate()}/${d.getMonth() + 1}`);
const shown = (seconds: number, range = 4.2) => ({ ...prediction(seconds, range), confidenceScore: "High" }) as ReturnType<typeof prediction>;

describe("periods and days", () => {
  it("theChartHasAPointAWeekBackFromTheLastDayAndKeepsThePeriodsStart", () => {
    expect(texts(weeklyDays(new Date(2026, 8, 10), today))).toEqual(["10/9", "16/9", "23/9", "30/9", "7/10"]);
    // A first day two days before the next point takes its place, so the period's first day is always on the chart.
    expect(texts(weeklyDays(new Date(2026, 8, 21), today))).toEqual(["21/9", "30/9", "7/10"]);
    expect(texts(weeklyDays(new Date(2026, 9, 5), today))).toEqual(["5/10", "7/10"]);
    // Across the clocks changing (25 Oct), each is still a local midnight.
    expect(weeklyDays(new Date(2026, 9, 20), new Date(2026, 10, 3)).map((d) => [d.getMonth(), d.getDate(), d.getHours()])).toEqual([[9, 20, 0], [9, 27, 0], [10, 3, 0]]);
    expect(weeklyDays(today, today)).toHaveLength(1);
  });

  it("aYearHalfTypedIsNotAPeriod", () => {
    for (const from of ["0002-09-01", "0202-09-01", "2023-10-06"]) {
      expect(datesPeriod(from, "2026-10-07", today)).toMatchObject({ period: null, problem: "Choose a first day in the last 3 years." });
    }
    expect(datesPeriod("2023-10-07", "2026-10-07", today).problem).toBeNull();
  });

  it("theLineIsAlwaysTheEightWeeksToTodayWhateverThePeriod", () => {
    expect(texts(lineDays(ASOF))).toEqual(["12/8", "19/8", "26/8", "2/9", "9/9", "16/9", "23/9", "30/9", "7/10"]);
    const days = predictionDays(periodOf(new Date(2026, 3, 20), new Date(2026, 5, 12)), today);
    expect(texts(days)[0]).toBe("20/4");
    expect(texts(days)).toContain("12/6");
    expect(texts(days)[days.length - 1]).toBe("7/10");
    expect(new Set(texts(days)).size).toBe(days.length);
  });

  it("thisTermIsTheTermToTodayOrTheLastStartedTerm", () => {
    const autumn = { id: "a", name: "Michaelmas", startsOn: "2026-09-28", endsOn: "2026-12-12" };
    const summer = { id: "s", name: "Trinity", startsOn: "2026-04-20", endsOn: "2026-06-12" };
    expect(termPeriod([summer, autumn], ASOF)).toEqual({ from: new Date(2026, 8, 28), to: today });
    expect(termPeriod([summer], ASOF)).toEqual({ from: new Date(2026, 3, 20), to: new Date(2026, 5, 12) });
    expect(termPeriod([], ASOF)).toBeNull();
  });

  it("aHeadingNamesItsPeriodAndNeverCallsAnEndedTermThisOne", () => {
    expect(periodName("weeks", weeksPeriod(today), today)).toBe("4 wks");
    expect(periodName("term", periodOf(new Date(2026, 8, 28), today), today)).toBe("this term");
    expect(periodName("term", periodOf(new Date(2026, 3, 20), new Date(2026, 5, 12)), today)).toBe("20 Apr–12 Jun");
    expect(periodName("dates", periodOf(today, today), today)).toBe("7 Oct");
  });

  it("yourDatesSayWhatIsWrongAndCountToToday", () => {
    expect(datesPeriod("", "2026-10-01", today).problem).toBe("Choose a first and a last day.");
    expect(datesPeriod("2026-10-08", "2026-10-09", today).problem).toBe("The first day can’t be after today.");
    expect(datesPeriod("2026-10-02", "2026-10-01", today).problem).toBe("Choose a first day on or before the last.");
    expect(datesPeriod("2026-10-01", "2026-11-01", today)).toEqual({ period: periodOf(new Date(2026, 9, 1), today), problem: null, clamped: true });
  });
});

describe("compareRows", () => {
  const reads = { practices: [], marks: [] };
  const members = (benSide: ClubMember["side"]) => [
    { id: ann, displayName: "Ann Archer", side: "stroke", gender: "F", category: "novice" }, { id: ben, displayName: "Ben Brook", side: benSide, gender: "M", category: "senior" },
  ] as ClubMember[];
  const predictions: SquadPredictions = new Map([[ann, new Map([["2026-09-10", shown(425)], ["2026-09-30", shown(423)], ["2026-10-07", shown(421)]])]]);
  const rows = (o: { data?: Parameters<typeof rosterData>[0]; benSide?: ClubMember["side"]; predictions?: SquadPredictions; period?: ReturnType<typeof weeksPeriod> } = {}) =>
    compareRows({ data: rosterData(o.data), members: members(o.benSide ?? "bow"), reads, predictions: o.predictions ?? predictions, period: o.period ?? weeksPeriod(today), now: ASOF });

  it("theTwoKNowIsTodaysPredictionWithItsRangeEvenWhenThePeriodEndedEarlier", () => {
    const past = { from: new Date(2026, 8, 10), to: new Date(2026, 8, 30) };
    const [row] = rows({ period: past });
    expect([row.twoKText, row.twoKRange, row.twoKIsTest]).toEqual(["7:01", "±4s", false]);
    // The trend is the period's own: 7:05 to 7:03 is half a second a split.
    expect(row.improved).toBe(-0.5);
    expect(row.line.map((p) => p.seconds)).toEqual([423, 421]);
  });

  it("withNoPredictionToShowItIsTheirLatestTestMarkedAsOne", () => {
    const twoKs = [["2026-05-01", 430_000], ["2026-09-01", 425_200]].map(([set_at, time_ms]) =>
      ({ user_id: ann, distance_key: "2k", distance_m: 2000, time_ms: time_ms as number, split_ms: 0, set_at: set_at as string }));
    const [row] = rows({ data: { twoKs }, predictions: new Map() });
    expect([row.twoKText, row.twoKRange, row.twoKIsTest]).toEqual(["7:05.2", null, true]);
  });

  it("aCoxHasNoTwoKLineOrTrend", () => {
    const withBen: SquadPredictions = new Map([[ben, new Map([["2026-09-10", shown(425)], ["2026-10-07", shown(421)]])]]);
    const cox = rows({ benSide: "cox", predictions: withBen })[1];
    expect([cox.twoKMs, cox.line, cox.improved]).toEqual([null, [], null]);
  });

  it("noErgPostsLooksNinetyDaysBeforeThePeriodAsNeedsDoingDoes", () => {
    const post = (day: string) => ({ ...rosterData().sessions[0], user_id: ben, id: day, session_date: day });
    expect(rows({ data: { sessions: [post("2026-06-12")] } })[1].hasErgPosts).toBe(true);
    // Read for the 8-week line, but too old to count.
    expect(rows({ data: { sessions: [post("2026-06-11")] } })[1].hasErgPosts).toBe(false);
  });
});

describe("lines", () => {
  it("aLineHasItsWeeksAndTheTestsSetInsideThem", () => {
    const days = weeklyDays(new Date(2026, 8, 23), today);
    const test = (user_id: string, set_at: string) => ({ user_id, distance_key: "2k", distance_m: 2000, time_ms: 424_000, split_ms: 0, set_at });
    const line = overTime({ id: ann, name: "Ann Archer", firstName: "Ann" }, 2, new Map([[ann, new Map([["2026-09-30", shown(423)]])]]), days,
      [test(ann, "2026-09-22"), test(ann, "2026-09-25"), test(ben, "2026-09-25")]);
    expect(line.points).toEqual([{ day: new Date(2026, 8, 30), seconds: 423 }]);
    expect(line.tests).toEqual([{ day: new Date(2026, 8, 25), seconds: 424 }]);
    expect(line.slot).toBe(2);
  });

  it("aNewLineTakesTheFirstFreeColour", () => {
    expect(freeSlot([])).toBe(0);
    expect(freeSlot([0, 2])).toBe(1);
    expect(freeSlot([0, 1, 2])).toBe(3);
  });

  it("aTestsDayIsTheLocalDay", () => {
    expect(localDayOf("2026-09-01")).toBe("2026-09-01");
    // 23:30 UTC on 30 Sep is 00:30 on 1 Oct in London (the tests run in Europe/London).
    expect(localDayOf("2026-09-30T23:30:00+00:00")).toBe("2026-10-01");
  });
});
