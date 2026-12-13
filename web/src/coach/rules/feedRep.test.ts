// Every case of Rowing PalsTests/FeedRepTests.swift, under the Swift names, plus the post's own labels.
import { describe, expect, it } from "vitest";
import { fastest, makeReps, ordinal, postedAgoLabel, postedLabel, splitTenthsText, type FeedRep } from "./feedRep";

const segment = (isInterval: boolean | null, times: number[] | null, metres: number[] | null, rates: number[] | null) =>
  makeReps(isInterval, times, metres, rates, 1000, 211_000);

const fiveK = (times: number[], metres: number[]) => makeReps(true, times, metres, null, 5000);

describe("FeedRepTests", () => {
  it("repsZipTimesDistancesAndRates", () => {
    const reps = makeReps(true, [105_000, 106_000], [500, 500], [30, 31]);
    expect(reps.map((r) => r.splitMs)).toEqual([105_000, 106_000]);
    expect(reps.map((r) => r.number)).toEqual([1, 2]);
    expect(reps.map((r) => r.rate)).toEqual([30, 31]);
    expect(reps.map((r) => r.distanceM)).toEqual([500, 500]);
  });

  it("repsWithoutRatesShowNoRate", () => {
    const reps = makeReps(true, [105_000, 106_000], [500, 500], null);
    expect(reps).toHaveLength(2);
    expect(reps.every((r) => r.rate === null)).toBe(true);
  });

  it("aZeroRateIsUnread", () => {
    expect(makeReps(true, [105_000, 106_000], [500, 500], [0, 31]).map((r) => r.rate)).toEqual([null, 31]);
  });

  it("continuousPieceHasNoReps", () => {
    expect(makeReps(false, null, null, null)).toEqual([]);
    expect(makeReps(null, [105_000], [500], null)).toEqual([]);
  });

  it("aRepWithNoTimeOrDistanceMeansNoTable", () => {
    expect(segment(true, [105_000, 0, 107_000], [500, 500, 0], [30, 30, 30])).toEqual([]);
  });

  it("splitIsRoundedFromTimeAndMetres", () => {
    expect(makeReps(true, [52_000], [250], null)[0].splitMs).toBe(104_000);
    expect(makeReps(true, [100_001], [499], null)[0].splitMs).toBe(100_201);
  });

  it("aTenByFiveHundredNeverShowsMoreThanTenReps", () => {
    const firstScreen = Array.from({ length: 8 }, (_, i) => 100_000 + (i + 1) * 100);
    const secondScreen = Array.from({ length: 7 }, (_, i) => 100_000 + (i + 4) * 100);
    const reps = fiveK([...firstScreen, ...secondScreen], Array(15).fill(500));
    expect(reps).toHaveLength(10);
    expect(reps.map((r) => r.timeMs)).toEqual(Array.from({ length: 10 }, (_, i) => 100_000 + (i + 1) * 100));
    expect(reps.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("repsMissingFromThePhotosShowNoTable", () => {
    expect(fiveK(Array.from({ length: 8 }, (_, i) => 100_000 + i + 1), Array(8).fill(500))).toEqual([]);
    expect(makeReps(true, Array(4).fill(60_000), [290, 288, 291, 287], null, 5800, 1_200_000)).toEqual([]);
  });

  it("timedRepsShowWhenTheirTimesMakeThePiece", () => {
    const reps = makeReps(true, Array(5).fill(300_000), [1400, 1410, 1395, 1402, 1388], null, 6995, 1_500_000);
    expect(reps).toHaveLength(5);
  });

  it("thePostSaysWhenItWentUp", () => {
    expect(postedLabel(new Date(2026, 11, 3, 18, 42))).toBe("Posted Thu 3 Dec 2026 at 18:42");
  });

  it("theFastestRepIsTheLowestSplitAndTheEarliestOnATie", () => {
    const rep = (number: number, splitMs: number): FeedRep => ({ number, timeMs: splitMs, distanceM: 500, splitMs, rate: null });
    expect(fastest([rep(1, 106_000), rep(2, 104_000), rep(3, 104_000)])?.number).toBe(2);
    expect(fastest([])).toBeNull();
  });
});

describe("post labels", () => {
  it("agoLabelsAreShort", () => {
    const now = new Date(2026, 11, 3, 12);
    const ago = (seconds: number) => postedAgoLabel(new Date(now.getTime() - seconds * 1000), now);
    expect([ago(30), ago(300), ago(7200), ago(86_400), ago(3 * 86_400), ago(15 * 86_400)]).toEqual(["just now", "5 min", "2h", "yesterday", "3d", "2w"]);
  });

  it("ordinalsFollowEnglish", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st", "111th"]);
  });

  it("splitsAlwaysHaveATenth", () => {
    expect(splitTenthsText(105_000)).toBe("1:45.0");
    expect(splitTenthsText(104_960)).toBe("1:45.0");
    expect(splitTenthsText(125_400)).toBe("2:05.4");
  });
});
