import { describe, expect, test } from "vitest";
import { at, practice } from "../rules/testFixtures";
import { boatLines, FILTERS, isAmber, linesFor, nextWeekDays, totals, weekLines } from "./needsYouRules";
import { mark, member, nextWeekFor, pastFour, TODAY, weekData } from "./testData";

describe("not answered", () => {
  test("notAnsweredOnlyIfInAudience", () => {
    const { nextWeek } = nextWeekFor(["ben", "tom"], [["tom", "going"]]);
    const data = weekData({ members: [member("ben", "Ben Carter"), member("tom", "Tom Ashworth"), member("sam", "Sam Reed")], nextWeek });
    const lines = weekLines(data, TODAY);
    // Ben is for the practice and hasn't answered; Tom answered; Sam isn't in its audience at all.
    expect(lines.map((l) => [l.kind, l.rowerId, l.fix])).toEqual([["notAnswered", "ben", "remind"]]);
    expect(lines[0].text).toBe("Hasn’t said if they can come next week");
  });

  test("answeringAnyOnePracticeCounts", () => {
    const first = practice(at(2026, 12, 15, 6, 30));
    const second = practice(at(2026, 12, 17, 6, 30));
    const data = weekData({
      members: [member("ben", "Ben Carter")],
      nextWeek: {
        practices: [first, second],
        audiences: { [first.id]: new Set(["ben"]), [second.id]: new Set(["ben"]) },
        responses: { [first.id]: [], [second.id]: [{ practiceId: second.id, userId: "ben", answer: "cant", reason: null, checkedInAt: null }] },
      },
    });
    expect(weekLines(data, TODAY)).toEqual([]);
  });

  test("aCancelledPracticeAsksNobody", () => {
    const { practice: p, nextWeek } = nextWeekFor(["ben"]);
    const data = weekData({ members: [member("ben", "Ben Carter")], nextWeek: { ...nextWeek, practices: [{ ...p, cancelled: true }] } });
    expect(weekLines(data, TODAY)).toEqual([]);
  });

  test("anAnswerWithOnlyACheckInIsNotAnAnswer", () => {
    const { nextWeek } = nextWeekFor(["ben"], [["ben", null]]);
    expect(weekLines(weekData({ members: [member("ben", "Ben Carter")], nextWeek }), TODAY).map((l) => l.kind)).toEqual(["notAnswered"]);
  });
});

describe("coming less", () => {
  /** `marks` for one rower over the four past practices. */
  const attending = (marks: ("present" | "late" | "absent" | "excused")[]) => {
    const past = pastFour();
    const data = weekData({ members: [member("ben", "Ben Carter")], practices: past, marks: marks.map((m, i) => mark(past[i], "ben", m)) });
    return weekLines(data, TODAY);
  };

  test("comingLessUnderSeventyPercent", () => {
    const lines = attending(["present", "present", "absent", "absent"]); // 2 of 4 = 50%
    expect(lines.map((l) => [l.kind, l.rowerId, l.fix, l.text])).toEqual([
      ["comingLess", "ben", "openRower", "Came to 50% of practices in the last 4 weeks"],
    ]);
    expect(attending(["present", "present", "present", "absent"])).toEqual([]); // 3 of 4 = 75%
  });

  test("comingLessNeedsFourPractices", () => {
    expect(attending(["absent", "absent", "absent"])).toEqual([]);
    expect(attending(["absent", "absent", "absent", "absent"]).map((l) => l.kind)).toEqual(["comingLess"]);
  });

  test("excusedLeftOut", () => {
    // 2 of 3 counted, and only 3 counted: too few practices, and 67% would be under 70.
    expect(attending(["present", "present", "absent", "excused"])).toEqual([]);
    // Excused doesn't count against: 3 of 4 counted.
    const past = [...pastFour(), practice(at(2026, 12, 10, 6, 30))];
    const data = weekData({
      members: [member("ben", "Ben Carter")], practices: past,
      marks: (["present", "present", "present", "absent", "excused"] as const).map((m, i) => mark(past[i], "ben", m)),
    });
    expect(weekLines(data, TODAY)).toEqual([]);
  });

  test("lateCountsAsAttended", () => {
    expect(attending(["late", "late", "late", "absent"])).toEqual([]); // 3 of 4 attended
    expect(attending(["late", "late", "absent", "absent"]).map((l) => l.kind)).toEqual(["comingLess"]);
  });

  test("onlyTheLastFourWeeksAndNoCancelledPracticesCount", () => {
    const old = practice(at(2026, 11, 10, 6, 30)); // before the window
    const cancelled = { ...practice(at(2026, 12, 5, 6, 30)), cancelled: true };
    const past = pastFour();
    const data = weekData({
      members: [member("ben", "Ben Carter")], practices: [old, cancelled, ...past],
      marks: [mark(old, "ben", "absent"), mark(cancelled, "ben", "absent"), ...past.map((p) => mark(p, "ben", "present"))],
    });
    expect(weekLines(data, TODAY)).toEqual([]);
  });

  test("linesAreNotAnsweredThenComingLessAndCarryTheGroup", () => {
    const past = pastFour();
    const { nextWeek } = nextWeekFor(["ben"]);
    const data = weekData({
      members: [member("ben", "Ben Carter"), member("amy", "Amy Moss", "F", "novice")], nextWeek, practices: past,
      marks: past.map((p) => mark(p, "amy", "absent")),
    });
    const lines = weekLines(data, TODAY);
    expect(lines.map((l) => [l.kind, l.name, l.group])).toEqual([["notAnswered", "Ben Carter", "seniorMen"], ["comingLess", "Amy Moss", "noviceWomen"]]);
    expect(new Set(lines.map((l) => l.key)).size).toBe(2);
  });
});

describe("totals and filters", () => {
  test("totalsCountAnsweredAndClubAttendance", () => {
    const past = pastFour();
    const { nextWeek } = nextWeekFor(["ben", "tom", "amy"], [["tom", "going"]]);
    const data = weekData({
      members: [member("ben", "Ben Carter"), member("tom", "Tom Ashworth"), member("amy", "Amy Moss", "F")], nextWeek, practices: past,
      marks: [...past.map((p) => mark(p, "tom", "present")), ...past.map((p) => mark(p, "amy", "absent"))],
    });
    const result = totals(data, weekLines(data, TODAY), TODAY);
    expect(result.map((t) => [t.filter, t.value, t.sub])).toEqual([
      ["notAnswered", "1 of 3", "Tap to see who hasn’t"],
      ["comingLess", "50%", "1 rower under 70%"],
      ["emptySeats", "0", "Water sessions in the next 7 days"],
    ]);
  });

  test("totalsStateNothingMadeUpWithNoData", () => {
    expect(totals(weekData(), [], TODAY).map((t) => [t.value, t.sub])).toEqual([["–", "No practices next week"], ["–", "0 rowers under 70%"], ["0", "Water sessions in the next 7 days"]]);
  });

  test("filtersShowTheirLinesAndOnlyBuiltChipsAreLive", () => {
    const past = pastFour();
    const { nextWeek } = nextWeekFor(["ben"]);
    const data = weekData({ members: [member("ben", "Ben Carter")], nextWeek, practices: past, marks: past.map((p) => mark(p, "ben", "absent")) });
    const lines = weekLines(data, TODAY);
    expect(linesFor(lines, "all")).toHaveLength(2);
    expect(linesFor(lines, "notAnswered").map((l) => l.kind)).toEqual(["notAnswered"]);
    expect(linesFor(lines, "comingLess").map((l) => l.kind)).toEqual(["comingLess"]);
    expect(FILTERS.filter((f) => f.live).map((f) => f.id)).toEqual(["all", "notAnswered", "comingLess", "emptySeats"]);
  });
});

describe("next week", () => {
  test("amberUnderHalf", () => {
    expect(isAmber(7, 16)).toBe(true);
    expect(isAmber(8, 16)).toBe(false);
    expect(isAmber(0, 0)).toBe(false);
  });

  test("sevenDaysFromNextMondayWithTimesAndCounts", () => {
    const { practice: p, nextWeek } = nextWeekFor(["a", "b", "c", "d"], [["a", "going"], ["b", "cant"]], "Water");
    const days = nextWeekDays(weekData({ nextWeek }), TODAY);
    expect(days.map((d) => d.label)).toEqual(["Mon 14 Dec", "Tue 15 Dec", "Wed 16 Dec", "Thu 17 Dec", "Fri 18 Dec", "Sat 19 Dec", "Sun 20 Dec"]);
    expect(days[1].practices).toEqual([{ id: p.id, time: "06:30", title: "Water", available: 1, audience: 4, amber: true }]);
    expect(days[0].practices).toEqual([]);
  });
});

describe("boat lines", () => {
  const session = (id: string, startsAt: Date, title = "Water") => ({ id, clubId: "c", practiceId: null, eventId: null, title, startsAt, endsAt: new Date(startsAt.getTime() + 36e5), meetAt: null, plan: null, createdBy: null });
  const boat = (id: string, sessionId: string, filled: number, sentAt: Date | null = at(2026, 12, 12, 9)) => ({
    id, sessionId, position: 0, name: `Boat ${id}`, boatType: "4-" as const, rigging: "stroke" as const, sides: null, savedBoatId: null, sentAt,
    colour: null, seats: Array.from({ length: filled }, (_, i) => ({ seat: i + 1, userId: `u${i}` })),
  });
  const lines = (sessions: ReturnType<typeof session>[], boats: ReturnType<typeof boat>[]) => boatLines(weekData({ water: { sessions, boats } }), TODAY);

  test("boatLinesNextSevenDays", () => {
    const s = session("s1", at(2026, 12, 14, 6, 30));
    // An empty seat, and a full boat not sent, are both unfinished; a full, sent boat is finished.
    expect(lines([s], [boat("a", "s1", 3)]).map((l) => [l.kind, l.boatId, l.emptySeats])).toEqual([["boatUnfinished", "a", 1]]);
    expect(lines([s], [boat("a", "s1", 4, null)]).map((l) => [l.kind, l.text])).toEqual([["boatUnfinished", "Water: Not sent to the crew yet"]]);
    expect(lines([s], [boat("a", "s1", 4)])).toEqual([]);
    // No boats: not crewed.
    expect(lines([s], []).map((l) => [l.kind, l.sessionId, l.text, l.fix])).toEqual([["notCrewed", "s1", "Not crewed yet", "crewBoat"]]);
    // Today counts; day 8 (the 20th) does not.
    expect(lines([session("t", at(2026, 12, 13, 18))], []).length).toBe(1);
    expect(lines([session("last", at(2026, 12, 19, 23, 0))], []).length).toBe(1);
    expect(lines([session("late", at(2026, 12, 20, 6, 30))], [])).toEqual([]);
    expect(lines([session("past", at(2026, 12, 12, 6, 30))], [])).toEqual([]);
  });

  test("boatsToFinishTotalAndEmptySeatsChip", () => {
    const a = session("s1", at(2026, 12, 14, 6, 30));
    const b = session("s2", at(2026, 12, 15, 6, 30));
    const ls = lines([a, b], [boat("x", "s1", 2), boat("y", "s1", 1)]);
    const t = totals(weekData({ water: { sessions: [a, b], boats: [] } }), ls, TODAY).find((x) => x.filter === "emptySeats");
    expect(t?.value).toBe("2"); // s1 (two boats, one session) and s2 (not crewed)
    expect(FILTERS.find((f) => f.id === "emptySeats")?.live).toBe(true);
    expect(linesFor(ls, "emptySeats").length).toBe(3);
  });
});
