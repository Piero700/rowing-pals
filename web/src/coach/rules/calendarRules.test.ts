import { describe, expect, it } from "vitest";
import * as CalendarRules from "./calendarRules";
import * as CoachingRules from "./coachingRules";
import type { AttendanceMark, AttendanceMarkLogEntry, ClubTerm, EventResponse, PracticeResponse } from "./calendarTypes";
import { at, event, plus, practice, uuid } from "./testFixtures";

const day = CalendarRules.dayText;
const mark = (userId: string, m: AttendanceMark["mark"], practiceId = uuid()): AttendanceMark =>
  ({ practiceId, userId, mark: m, setBy: null, setAt: new Date() });

// MARK: - Weeks and months (decision 69)

describe("weeks and months", () => {
  it("theWeekStartsOnTheClubsDay", () => {
    const friday = at(2026, 10, 16, 12);
    const monday = CalendarRules.weekStart(friday, "monday");
    const sunday = CalendarRules.weekStart(friday, "sunday");
    expect(day(monday)).toBe("2026-10-12");
    expect(day(sunday)).toBe("2026-10-11");
    expect(CalendarRules.days(monday)).toHaveLength(7);
  });

  it("aMondayIsTheStartOfItsOwnWeek", () => {
    expect(day(CalendarRules.weekStart(at(2026, 10, 19, 6, 30), "monday"))).toBe("2026-10-19");
  });

  it("theMonthGridIsWholeWeeksFromTheClubsDay", () => {
    // 1 Oct 2026 is a Thursday: three blanks before it with Monday weeks, four with Sunday.
    const monday = CalendarRules.monthGridBlanks(at(2026, 10, 16), "monday");
    const sunday = CalendarRules.monthGridBlanks(at(2026, 10, 16), "sunday");
    expect(monday.slice(0, 3).every((d) => d === null) && monday[3] !== null).toBe(true);
    expect(sunday.slice(0, 4).every((d) => d === null) && sunday[4] !== null).toBe(true);
    expect(monday.length % 7 === 0 && sunday.length % 7 === 0).toBe(true);
    expect(monday.filter((d) => d !== null)).toHaveLength(31);
    expect(CalendarRules.weekdayInitials("monday")[0]).toBe("M");
    expect(CalendarRules.weekdayInitials("sunday")[0]).toBe("S");
  });

  // MARK: - The rower's month (decision 115)

  it("theRowersMonthIsWholeWeeksFromTheClubsDay", () => {
    const weeks = CalendarRules.monthWeeks(at(2026, 12, 3), "monday");
    expect(weeks).toHaveLength(5);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(day(weeks[0][0])).toBe("2026-11-30");
    expect(day(weeks[weeks.length - 1][6])).toBe("2027-01-03");

    const sundayWeeks = CalendarRules.monthWeeks(at(2026, 12, 3), "sunday");
    expect(day(sundayWeeks[0][0])).toBe("2026-11-29");
    expect(day(sundayWeeks[sundayWeeks.length - 1][6])).toBe("2027-01-02");
  });

  it("februaryStartingOnAMondayIsFourWeeks", () => {
    expect(CalendarRules.monthWeeks(at(2027, 2, 10), "monday")).toHaveLength(4);
  });

  // The week the clocks go back in London (25 Oct 2026): the week still shows seven separate days.
  it("clockChangeWeekHasSevenDays", () => {
    const week = CalendarRules.monthGrid(at(2026, 10, 1), "monday").find((w) => day(w[0]) === "2026-10-19");
    expect(week).toBeDefined();
    expect(new Set(week!.map(day)).size).toBe(7);
    expect(day(week![6])).toBe("2026-10-25");
    expect(week!.every((d) => d.getHours() === 0 && d.getMinutes() === 0)).toBe(true);
  });
});

// MARK: - Answers (decision 68)

describe("answers", () => {
  it("answersCloseWhenThePracticeStarts", () => {
    const start = at(2026, 10, 20, 6, 30);
    const p = practice(start);
    expect(CalendarRules.canAnswer(p, plus(start, -1))).toBe(true);
    expect(CalendarRules.canAnswer(p, start)).toBe(false);
    expect(CalendarRules.canAnswer(practice(start, { cancelled: true }), plus(start, -60))).toBe(false);
  });

  it("checkInOpensHalfAnHourBefore", () => {
    const start = at(2026, 10, 20, 6, 30);
    const p = practice(start, { minutes: 90 });
    expect(CalendarRules.canCheckIn(p, plus(start, -31))).toBe(false);
    expect(CalendarRules.canCheckIn(p, plus(start, -30))).toBe(true);
    expect(CalendarRules.canCheckIn(p, plus(start, 89))).toBe(true);
    expect(CalendarRules.canCheckIn(p, plus(start, 91))).toBe(false);
  });

  it("theDaySummaryReadsLikeTheCanvas", () => {
    const morning = practice(at(2026, 10, 20, 6, 30));
    const evening = practice(at(2026, 10, 20, 18));
    const s = (a: "going" | "cant" | null, b: "going" | "cant" | null) =>
      CalendarRules.daySummary([{ practice: morning, answer: a }, { practice: evening, answer: b }]);
    expect(s(null, null)).toBe("Not answered");
    expect(s("going", null)).toBe("1 of 2 answered");
    expect(s("going", "going")).toBe("Both sessions");
    expect(s("cant", "going")).toBe("Evening only");
    expect(s("going", "cant")).toBe("Morning only");
    expect(s("cant", "cant")).toBe("Can’t make it");
    expect(CalendarRules.daySummary([{ practice: morning, answer: "going" }])).toBe("Available");
  });

  it("availableForTheRestSkipsAnsweredAndStartedSessions", () => {
    const now = at(2026, 10, 18, 12);
    const past = practice(at(2026, 10, 18, 7));
    const answered = practice(at(2026, 10, 19, 6, 30));
    const open = practice(at(2026, 10, 20, 6, 30));
    const rest = CalendarRules.unanswered([past, answered, open], { [answered.id]: "cant" }, now);
    expect(rest.map((p) => p.id)).toEqual([open.id]);
  });
});

// MARK: - The coach's counts and totals

describe("counts and totals", () => {
  it("countsCoverEveryoneThePracticeIsFor", () => {
    const p = practice(at(2026, 10, 20, 6, 30));
    const [a, b, c, d] = [uuid(), uuid(), uuid(), uuid()];
    const response = (userId: string, answer: PracticeResponse["answer"], reason: string | null = null): PracticeResponse =>
      ({ practiceId: p.id, userId, answer, reason, checkedInAt: null });
    const responses = [response(a, "going"), response(b, "cant", "Lecture"), response(c, null)];
    expect(CalendarRules.counts(new Set([a, b, c, d]), responses)).toEqual({ available: 1, cant: 1, noAnswer: 2 });
  });

  it("excusedIsLeftOutOfTheTotal", () => {
    const totals = CalendarRules.totals(["present", "late", "absent", "excused", "present"]);
    expect(totals.attended).toBe(3);
    expect(totals.counted).toBe(4);
    expect(CalendarRules.percentText(totals)).toBe("75%");
    expect(CalendarRules.percentText(CalendarRules.totals(["excused"]))).toBeNull();
  });

  it("aSeriesSaysWhichDayItRepeats", () => {
    expect(CalendarRules.repeatCaption(practice(at(2026, 10, 16, 17, 30), { series: true }))).toBe("every Friday");
    expect(CalendarRules.repeatCaption(practice(at(2026, 10, 16, 17, 30)))).toBeNull();
  });

  it("eventsCoverTheirDays", () => {
    const race = event("2026-10-31", "2026-11-01");
    expect(CalendarRules.eventCovers(race, "2026-10-31")).toBe(true);
    expect(CalendarRules.eventCovers(race, "2026-11-01")).toBe(true);
    expect(CalendarRules.eventCovers(race, "2026-11-02")).toBe(false);
    expect(CalendarRules.eventDays(race)).toBe("Sat 31 Oct – Sun 1 Nov");
  });
});

// MARK: - Register (decision 39)

describe("register", () => {
  it("theRegisterStartsFromWhatTheRowerDid", () => {
    expect(CalendarRules.startingMark("going", true, false)).toEqual({ mark: "present", isSuggested: false });
    expect(CalendarRules.startingMark(null, false, true)).toEqual({ mark: "present", isSuggested: true });
    expect(CalendarRules.startingMark("cant", false, false)).toEqual({ mark: "excused", isSuggested: false });
    expect(CalendarRules.startingMark("going", false, false)).toEqual({ mark: "absent", isSuggested: false });
    expect(CalendarRules.startingMark(null, false, false).mark).toBeNull();
  });

  it("eachRegisterRowSaysWhatTheRowerSaidAndDid", () => {
    expect(CalendarRules.registerLine("going", null, at(2026, 10, 16, 17, 22), true)).toBe("Said available · checked in 17:22");
    expect(CalendarRules.registerLine("cant", "Exam tomorrow", null, false)).toBe("Can’t make it · “Exam tomorrow”");
    expect(CalendarRules.registerLine("going", "First hour", null, false)).toBe("Said available · “First hour”");
    expect(CalendarRules.registerLine(null, null, null, true)).toBe("No reply · posted on the erg today");
  });

  it("theLastChangeToAMarkIsShown", () => {
    const [practiceId, userId, coach] = [uuid(), uuid(), uuid()];
    const entry = (m: AttendanceMarkLogEntry["mark"], setAt: Date): AttendanceMarkLogEntry =>
      ({ practiceId, userId, mark: m, setBy: coach, setAt });
    const first = entry("present", at(2026, 10, 16, 17, 40));
    const second = entry("late", at(2026, 10, 16, 17, 45));
    expect(CalendarRules.lastChange([first])).toBeNull();
    const change = CalendarRules.lastChange([second, first]);
    expect(change?.from).toBe("present");
    expect(change?.to.mark).toBe("late");
  });
});

// MARK: - Totals and terms

describe("totals and terms", () => {
  it("attendanceIsCountedPerGroup", () => {
    const [practiceId, a, b] = [uuid(), uuid(), uuid()];
    const marks = [mark(a, "present", practiceId), mark(a, "excused"), mark(b, "absent", practiceId)];
    expect(CalendarRules.totalsOf(marks, new Set([a]))).toEqual({ attended: 1, counted: 1 });
    expect(CalendarRules.percentText(CalendarRules.totalsOf(marks, new Set([a, b])))).toBe("50%");
  });

  it("theTermHoldingTodayIsFound", () => {
    const autumn: ClubTerm = { id: uuid(), name: "Autumn", startsOn: "2026-09-29", endsOn: "2026-12-05" };
    const spring: ClubTerm = { id: uuid(), name: "Spring", startsOn: "2027-01-12", endsOn: "2027-03-20" };
    expect(CalendarRules.term("2026-10-16", [autumn, spring])).toEqual(autumn);
    expect(CalendarRules.term("2026-12-25", [autumn, spring])).toBeNull();
    expect(CalendarRules.termText(autumn)).toBe("Autumn · 29 Sep – 5 Dec");
  });

  it("aRaceCountsWhoCanRace", () => {
    const [eventId, a, b, c] = [uuid(), uuid(), uuid(), uuid()];
    const responses: EventResponse[] = [
      { eventId, userId: a, canCome: true, reason: null },
      { eventId, userId: b, canCome: false, reason: "Wedding" },
    ];
    expect(CalendarRules.eventCounts(new Set([a, b, c]), responses)).toEqual({ available: 1, cant: 1, noAnswer: 1 });
  });

  it("practicesAddToWorkoutAttendance", () => {
    const rower = uuid();
    const marks = [mark(rower, "late"), mark(rower, "absent"), mark(rower, "excused")];
    const result = CoachingRules.addingPractices(marks, { [rower]: { attended: 3, set: 4 } });
    expect(result[rower]).toEqual({ attended: 4, set: 6 });
  });

  it("coachingWeeksFollowTheClubsDay", () => {
    // Wednesday 21 Oct: three days have ended in a Sunday week, two in a Monday week.
    const wednesday = at(2026, 10, 21, 12);
    expect(CoachingRules.proRataTargetM(70_000, wednesday, "monday")).toBe(20_000);
    expect(CoachingRules.proRataTargetM(70_000, wednesday, "sunday")).toBe(30_000);
  });
});

// MARK: - Practice times (user, 2026-10-17)

describe("session times", () => {
  it("aPracticeEndsTwoHoursAfterItStarts", () => {
    expect(CalendarRules.time(CalendarRules.defaultEnd(at(2026, 10, 20, 17, 30)))).toBe("19:30");
  });

  it("aLateStartEndsBeforeMidnight", () => {
    const start = at(2026, 10, 20, 22, 45);
    const end = CalendarRules.defaultEnd(start);
    expect(CalendarRules.time(end)).toBe("23:59");
    expect(day(end)).toBe(day(start));
  });

  it("theEndCantBeBeforeTheStart", () => {
    const start = at(2026, 10, 20, 6, 30);
    expect(CalendarRules.earliestEnd(start).getTime()).toBeGreaterThan(start.getTime());
  });
});
