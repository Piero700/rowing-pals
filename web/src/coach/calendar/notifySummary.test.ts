import { describe, expect, it } from "vitest";
import { announcementNotifySummary, changeNotifySummary, practiceNotifySummary, seriesDates } from "./notifySummary";

const tue = new Date(2026, 11, 15);
const base = { remind: true, rowers: 14, squadNames: ["SM squad", "SW squad"], day: tue, start: "06:30", repeats: true, repeatUntil: new Date(2027, 2, 30) };

describe("practiceNotifySummary", () => {
  it("namesTheSquadsTimeAndSeries", () => {
    expect(practiceNotifySummary(base)).toBe("Notifies 14 rowers (SM squad, SW squad) · Tue 15 Dec 06:30 · every Tuesday until 30 Mar (16 practices)");
  });
  it("saysWholeClubForNoSquads", () => {
    expect(practiceNotifySummary({ ...base, squadNames: [] })).toContain("(whole club)");
  });
  it("leavesOutTheSeriesForOnePractice", () => {
    expect(practiceNotifySummary({ ...base, rowers: 1, squadNames: [], repeats: false, repeatUntil: null })).toBe("Notifies 1 rower (whole club) · Tue 15 Dec 06:30");
  });
  it("saysOnePracticeForASeriesOfOne", () => {
    expect(practiceNotifySummary({ ...base, repeatUntil: tue })).toContain("(1 practice)");
  });
  it("saysNoOneIsNotifiedWithTheReminderOff", () => {
    expect(practiceNotifySummary({ ...base, remind: false })).toBe("No one is notified");
  });
});

describe("changeNotifySummary", () => {
  it("countsPracticesAndRowers", () => {
    expect(changeNotifySummary({ action: "change", practices: 9, rowers: 14, remind: true })).toBe("Changes 9 practices · notifies 14 rowers");
    expect(changeNotifySummary({ action: "cancel", practices: 1, rowers: 14, remind: true })).toBe("Cancels 1 practice · notifies 14 rowers");
  });
  it("endsWithNoOneIsNotifiedWhenRemindIsOff", () => {
    expect(changeNotifySummary({ action: "cancel", practices: 2, rowers: 14, remind: false })).toBe("Cancels 2 practices · no one is notified");
  });
});

describe("announcementNotifySummary", () => {
  it("saysWhoGetsTheAlert", () => {
    expect(announcementNotifySummary({ alert: true, rowers: 27 })).toBe("Notifies 27 rowers now");
    expect(announcementNotifySummary({ alert: false, rowers: 27 })).toBe("No one is notified");
  });
});

describe("seriesDates", () => {
  it("hasSixteenTuesdaysAcrossTheEndOfSummerTime", () => {
    const dates = seriesDates(tue, new Date(2027, 2, 30));
    expect(dates).toHaveLength(16);
    expect(dates.every((d) => d.getDay() === 2 && d.getHours() === 0)).toBe(true);
    expect(dates[15]).toEqual(new Date(2027, 2, 30));
  });
  it("isJustTheFirstWhenUntilIsBefore", () => {
    expect(seriesDates(tue, new Date(2026, 11, 1))).toEqual([tue]);
  });
});

describe("with nobody to tell", () => {
  it("neverSaysZeroRowers", () => {
    expect(practiceNotifySummary({ ...base, rowers: 0 })).toBe("No one is notified");
    expect(changeNotifySummary({ action: "change", practices: 7, rowers: 0, remind: true })).toBe("Changes 7 practices · no one is notified");
    expect(announcementNotifySummary({ alert: true, rowers: 0 })).toBe("No one is notified");
  });
  it("saysOnePracticeWhenTheSeriesEndsBeforeItStarts", () => {
    expect(practiceNotifySummary({ ...base, repeatUntil: new Date(2026, 11, 1) })).toContain("(1 practice)");
  });
});
