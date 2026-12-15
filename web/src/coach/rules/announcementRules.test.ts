import { describe, expect, it } from "vitest";
import { ANNOUNCEMENT_DURATIONS, canManage, durationLabel, expiry, fromLocalInput, isLive, listLine, live, momentText, postedText, problem, toLocalInput, type Announcement } from "./announcementRules";
import { at } from "./testFixtures";

const date = (d: number, h = 12, m = 0) => at(2026, 10, d, h, m);
const announcement = (posted: Date, expires: Date): Announcement => ({
  id: `a-${posted.getTime()}`, clubId: "c-1", heading: "Kit order closes Friday", message: null, expiresAt: expires, createdBy: null, createdAt: posted, audience: "club", squads: [],
});

describe("AnnouncementRulesTests", () => {
  it("anAnnouncementStaysTwentyFourHoursUnlessTheCoachSaysOtherwise", () => {
    const now = date(17, 18, 20);
    expect(ANNOUNCEMENT_DURATIONS[0]).toBe("day");
    expect(expiry(now, "day", now)).toEqual(date(18, 18, 20));
    expect(expiry(now, "week", now)).toEqual(date(24, 18, 20));
    const custom = date(20, 9);
    expect(expiry(now, "custom", custom)).toEqual(custom);
  });

  it("onlyAnnouncementsStillUpAreOnTheFeedNewestFirst", () => {
    const now = date(17);
    const older = announcement(date(15), date(18));
    const newer = announcement(date(16), date(19));
    const ended = announcement(date(10), date(12));
    expect(live([older, ended, newer], now)).toEqual([newer, older]);
  });

  it("whenItWasPostedReadsNaturally", () => {
    const now = date(17, 18);
    expect(postedText(date(17, 9), now)).toBe("today");
    expect(postedText(date(16, 9), now)).toBe("yesterday");
    expect(postedText(date(14, 9), now)).toBe("Wed");
    expect(postedText(date(2, 9), now)).toBe("Fri 2 Oct");
  });

  it("coachesAndOwnersLookAfterAnnouncements", () => {
    expect(canManage(true, "member")).toBe(true);
    expect(canManage(false, "owner")).toBe(true);
    expect(canManage(false, "co_owner")).toBe(true);
    expect(canManage(false, "admin")).toBe(false);
    expect(canManage(false, "member")).toBe(false);
  });
});

describe("the editor’s rules", () => {
  it("headingLimit", () => {
    const later = date(18);
    expect(problem("x".repeat(80), later, date(17))).toBeNull();
    expect(problem("x".repeat(81), later, date(17))).toBe("Keep the heading to 80 characters.");
    expect(problem("   ", later, date(17))).toBe("Give it a heading.");
    expect(problem("Kit", date(17), date(17))).toBe("Choose a time in the future for it to come off the Feed.");
  });

  it("durations", () => {
    expect(ANNOUNCEMENT_DURATIONS.map(durationLabel)).toEqual(["24 hours", "3 days", "1 week", "Until…"]);
    expect(expiry(date(17, 18), "threeDays", date(17))).toEqual(date(20, 18));
  });

  it("anEndedOneIsNotLiveAndReadsAsEnded", () => {
    const now = date(17, 12);
    const ended = announcement(date(10), date(12));
    expect(isLive(ended, now)).toBe(false);
    expect(listLine(ended, "Sarah Lin", now)).toBe("Sarah Lin · ended Mon 12 Oct");
    expect(listLine(announcement(date(16), date(23, 18, 20)), null, now)).toBe("posted Fri 16 Oct · until Fri 23 Oct, 18:20");
    const novices = { ...ended, audience: "squads" as const, squads: [{ id: "q1", name: "Novices" }, { id: "q2", name: "Seniors" }] };
    expect(listLine(novices, "Sarah Lin", now)).toBe("Sarah Lin · for Novices, Seniors · ended Mon 12 Oct");
    expect(listLine({ ...novices, squads: [] }, null, now)).toBe("for squads no longer in your club · ended Mon 12 Oct");
    expect(momentText(date(18, 18, 20))).toBe("Sun 18 Oct, 18:20");
  });

  it("aDateTimeInputRoundTripsLocalTime", () => {
    const d = date(25, 1, 30);
    expect(toLocalInput(d)).toBe("2026-10-25T01:30");
    expect(fromLocalInput("2026-10-25T01:30")).toEqual(d);
    expect(fromLocalInput("")).toBeNull();
  });

  it("postedTextCountsCalendarDaysAcrossTheClockChange", () => {
    // 25 Oct 2026 is the 25-hour day; 19 Oct is 6 calendar days before the 25th.
    expect(postedText(date(19, 23), at(2026, 10, 25, 0, 30))).toBe("Mon");
  });
});
