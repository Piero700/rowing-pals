import { describe, expect, test } from "vitest";
import { at, practice } from "../rules/testFixtures";
import type { Prediction } from "../../paceEngine/prediction";
import type { SquadPredictions } from "../predictions/computePredictions";
import type { RosterData, RosterProfile, UserSessionRow } from "../predictions/rosterData";
import {
  answerLines, attendanceLines, boatLines, fasterTally, isAmber, lineText, registerLines, progressDays, progressLines, weekName, type NeedLine, type NeedsWeekData,
  type ProgressInput,
} from "./needsYouRules";
import { mark, member, nextWeekFor, pastFour, TODAY, weekData } from "./testData";

const weekLines = (data: NeedsWeekData, now: Date): NeedLine[] => [...answerLines(data, now), ...attendanceLines(data, now)];

describe("not answered", () => {
  test("notAnsweredOnlyIfInAudience", () => {
    const { nextWeek } = nextWeekFor(["ben", "tom"], [["tom", "going"]]);
    const data = weekData({ members: [member("ben", "Ben Carter"), member("tom", "Tom Ashworth"), member("sam", "Sam Reed")], nextWeek });
    const lines = weekLines(data, TODAY);
    // Ben is for the practice and hasn't answered; Tom answered; Sam isn't in its audience at all.
    expect(lines.map((l) => [l.kind, l.rowerId, l.fix])).toEqual([["notAnswered", "ben", "remind"]]);
    expect(lines[0].text).toBe("Hasn’t said if they can come next week");
  });

  test("answeringOneOfTwoIsStillALineAndSaysHowMany", () => {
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
    const [line] = weekLines(data, TODAY);
    expect(line.text).toBe("Has answered 1 of 2 sessions next week");
    expect(line.aboutDay).toEqual(first.startsAt); // the one still to answer
    data.nextWeek.responses[first.id] = [{ practiceId: first.id, userId: "ben", answer: "going", reason: null, checkedInAt: null }];
    expect(weekLines(data, TODAY)).toEqual([]);
  });

  test("yourOwnLineIsToYou", () => {
    const { nextWeek } = nextWeekFor(["ben"]);
    const [line] = weekLines(weekData({ members: [member("ben", "Ben Carter")], nextWeek }), TODAY);
    expect(lineText(line, "ben")).toBe("You haven’t said if you can come next week");
    expect(lineText(line, "amy")).toBe(line.text);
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
      ["comingLess", "ben", "openRower", "Came to 50% of sessions in the last 4 weeks"],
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

describe("which week", () => {
  test("weeksAreNamedFromToday", () => {
    const name = (day: number, month = 12, year = 2026) => weekName(at(year, month, day), TODAY, "monday");
    expect([name(7), name(14), name(30, 11), name(21), name(4, 1, 2027)]).toEqual(["this week", "next week", "last week", "the week of 21 Dec", "the week of 4 Jan"]);
  });

  test("aLineForEachWeekAndOnlyWhileASessionIsAhead", () => {
    const evening = practice(at(2026, 12, 13, 18));
    const gone = practice(at(2026, 12, 8, 6, 30));
    const { nextWeek } = nextWeekFor(["ben"]);
    const asks = { [evening.id]: new Set(["ben", "tom"]), [gone.id]: new Set(["ben", "tom", "sam"]) };
    const data = weekData({
      members: [member("ben", "Ben"), member("tom", "Tom"), member("sam", "Sam")], nextWeek,
      shownWeek: { practices: [gone, evening], audiences: asks, responses: { [evening.id]: [{ practiceId: evening.id, userId: "tom", answer: "going", reason: null, checkedInAt: null }] } },
    });
    const lines = answerLines(data, TODAY);
    // Tom has answered what is still ahead, and Sam's only session has gone: neither is chased.
    expect(lines.map((l) => [l.rowerId, l.week?.name, l.key])).toEqual([
      ["ben", "this week", "notAnswered:2026-12-07:ben"], ["ben", "next week", "notAnswered:2026-12-14:ben"],
    ]);
    expect(lines[0].aboutDay).toEqual(evening.startsAt);
  });

  test("theStampChangesWithTheAnswerSoATickLapses", () => {
    const first = practice(at(2026, 12, 15, 6, 30));
    const second = practice(at(2026, 12, 17, 6, 30));
    const said = (ids: string[]) => answerLines(weekData({
      members: [member("ben", "Ben")],
      nextWeek: {
        practices: [first, second], audiences: { [first.id]: new Set(["ben"]), [second.id]: new Set(["ben"]) },
        responses: Object.fromEntries(ids.map((id) => [id, [{ practiceId: id, userId: "ben", answer: "going" as const, reason: null, checkedInAt: null }]])),
      },
    }), TODAY).map((l) => l.stamp);
    expect(said([])).toEqual(["0 of 2"]);
    expect(said([first.id])).toEqual(["1 of 2"]);
  });
});

describe("under half", () => {
  test("amberUnderHalf", () => {
    expect(isAmber(7, 16)).toBe(true);
    expect(isAmber(8, 16)).toBe(false);
    expect(isAmber(0, 0)).toBe(false);
  });
});

describe("boat lines", () => {
  const session = (id: string, startsAt: Date, title = "Water") => ({ id, clubId: "c", practiceId: null, eventId: null, title, startsAt, endsAt: new Date(startsAt.getTime() + 36e5), meetAt: null, plan: null, createdBy: null });
  const boat = (id: string, sessionId: string, filled: number, sentAt: Date | null = at(2026, 12, 12, 9)) => ({
    id, sessionId, position: 0, name: `Boat ${id}`, boatType: "4-" as const, rigging: "stroke" as const, sides: null, savedBoatId: null, sentAt, lastSentAt: sentAt,
    colour: null, seats: Array.from({ length: filled }, (_, i) => ({ seat: i + 1, userId: `u${i}` })),
  });
  const lines = (sessions: ReturnType<typeof session>[], boats: ReturnType<typeof boat>[]) => boatLines(weekData({ water: { sessions, boats } }), TODAY);

  test("boatLinesThisWeekAndTheNext", () => {
    const s = session("s1", at(2026, 12, 14, 6, 30));
    // An empty seat, and a full boat not sent, are both unfinished; a full, sent boat is finished.
    expect(lines([s], [boat("a", "s1", 3)]).map((l) => [l.kind, l.boatId, l.emptySeats])).toEqual([["boatUnfinished", "a", 1]]);
    expect(lines([s], [boat("a", "s1", 4, null)]).map((l) => [l.kind, l.text])).toEqual([["boatUnfinished", "Water: Not published to the crew yet"]]);
    expect(lines([s], [{ ...boat("a", "s1", 4, null), lastSentAt: at(2026, 12, 12, 9) }]).map((l) => l.text)).toEqual(["Water: Changed since published"]);
    expect(lines([s], [boat("a", "s1", 4)])).toEqual([]);
    // No boats: not crewed.
    expect(lines([s], []).map((l) => [l.kind, l.sessionId, l.text, l.fix])).toEqual([["notCrewed", "s1", "Not crewed yet", "crewBoat"]]);
    // Today to the end of next week.
    expect(lines([session("t", at(2026, 12, 13, 18))], []).length).toBe(1);
    expect(lines([session("last", at(2026, 12, 20, 23, 0))], []).length).toBe(1);
    expect(lines([session("late", at(2026, 12, 21, 6, 30))], [])).toEqual([]);
    expect(lines([session("past", at(2026, 12, 12, 6, 30))], [])).toEqual([]);
  });

  test("anOutingNobodyHasPlannedBoatsForIsNotCrewedOnce", () => {
    const p = practice(at(2026, 12, 15, 6, 30), { title: "Water", activity: "water" });
    const erg = practice(at(2026, 12, 16, 6, 30), { title: "Ergs", activity: "erg" });
    const nextWeek = { practices: [p, erg], audiences: {}, responses: {} };
    expect(boatLines(weekData({ nextWeek }), TODAY).map((l) => [l.kind, l.practiceId, l.sessionId, l.key])).toEqual([["notCrewed", p.id, undefined, `notCrewed:${p.id}`]]);
    // Once it has an outing of its own the line keeps its key, so who it's assigned to stays.
    const s = { ...session("s1", p.startsAt), practiceId: p.id };
    expect(boatLines(weekData({ nextWeek, water: { sessions: [s], boats: [] } }), TODAY).map((l) => [l.sessionId, l.key])).toEqual([["s1", `notCrewed:${p.id}`]]);
  });
});

// MARK: - Progress lines

const pred = (split: number, confidenceScore = "High") => ({ confidenceScore, predictedTotalTimeSeconds: split * 4 }) as unknown as Prediction;
const profile = (id: string, name: string): RosterProfile => ({
  id, display_name: name, avatar_path: null, category: "senior", gender: "M", is_private: false, is_coach: false, weekly_target_m: 0, created_at: "2026-01-01",
});
const erg = (userId: string, date: string) => ({ user_id: userId, session_date: date }) as unknown as UserSessionRow;
const roster = (o: Partial<RosterData> = {}): RosterData => ({
  profiles: [], squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [], ...o,
});
const [FROM, TO] = progressDays(TODAY);
/** Predictions for one rower at four weeks ago and today. */
const preds = (id: string, start: Prediction | null, end: Prediction | null): SquadPredictions =>
  new Map([[id, new Map([[`${FROM.getFullYear()}-${String(FROM.getMonth() + 1).padStart(2, "0")}-${String(FROM.getDate()).padStart(2, "0")}`, start], ["2026-12-13", end]])]]);
const input = (o: Partial<ProgressInput> = {}): ProgressInput => ({ roster: roster(), members: [], predictions: new Map(), ...o });

describe("progress lines", () => {
  test("progressIsJudgedFromFourWeeksAgoToToday", () => {
    expect([FROM, TO].map((d) => [d.getMonth() + 1, d.getDate()])).toEqual([[11, 16], [12, 13]]);
  });

  test("notFasterLine", () => {
    const ben = profile("ben", "Ben Carter");
    const lines = progressLines(input({
      roster: roster({ profiles: [ben], sessions: [erg("ben", "2026-12-10")] }), members: [member("ben", "Ben Carter")],
      predictions: preds("ben", pred(104), pred(104.4)),
    }), TODAY);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      kind: "notFaster", rowerId: "ben", fix: "seePieces", key: "notFaster:ben", text: "2k trend +0.4 s/500m over 4 weeks", group: "seniorMen",
    });
  });

  test("slowerOrUnchangedIsStillNotFasterAndMinusPointTwoToo", () => {
    const text = (end: number) => progressLines(input({
      roster: roster({ profiles: [profile("ben", "Ben")], sessions: [erg("ben", "2026-12-10")] }), predictions: preds("ben", pred(104), pred(end)),
    }), TODAY).map((l) => l.text);
    expect(text(104)).toEqual(["2k trend 0.0 s/500m over 4 weeks"]);
    expect(text(103.8)).toEqual(["2k trend −0.2 s/500m over 4 weeks"]);
    expect(text(103.7)).toEqual([]); // −0.3 is faster (at or under)
  });

  test("agreesWithCompareAtTheHalfwayRounding", () => {
    // 104 -> 103.75 is -0.25: half away rounds to -0.3, at the line, so faster (no line); 103.8 is -0.2, a line.
    const run = (end: number) => progressLines(input({
      roster: roster({ profiles: [profile("ben", "Ben")], sessions: [erg("ben", "2026-12-10")] }), predictions: preds("ben", pred(104), pred(end)),
    }), TODAY).length;
    expect(run(103.75)).toBe(0);
    expect(run(103.8)).toBe(1);
  });

  test("noLineWhenEitherPredictionIsMissingOrHidden", () => {
    const run = (a: Prediction | null, b: Prediction | null) => progressLines(input({
      roster: roster({ profiles: [profile("ben", "Ben")], sessions: [erg("ben", "2026-12-10")] }), predictions: preds("ben", a, b),
    }), TODAY);
    expect(run(null, pred(104))).toEqual([]);
    expect(run(pred(104), null)).toEqual([]);
    expect(run(pred(104, "Insufficient Data"), pred(105))).toEqual([]);
  });

  test("aPredictionFromOnlyADeclaredBestGivesNoNotFasterLine", () => {
    const i = input({
      roster: roster({ profiles: [profile("ben", "Ben")], declaredBests: [{ id: "d", distance_m: 2000, time_ms: 416_000, set_on: "2026-11-01", user_id: "ben" }] }),
      predictions: preds("ben", pred(104), pred(106)),
    });
    expect(progressLines(i, TODAY)).toEqual([]);
    expect(fasterTally(i, TODAY)).toEqual({ faster: 0, counted: 0 });
  });

  test("failedDeclaredBestsReadHidesNoErgPostsOnly", () => {
    const i = input({
      roster: roster({ profiles: [profile("ben", "Ben"), profile("tom", "Tom")], sessions: [erg("tom", "2026-12-10")], declaredBestsFailed: true }),
      predictions: preds("tom", pred(104), pred(105)),
    });
    expect(progressLines(i, TODAY).map((l) => [l.kind, l.rowerId])).toEqual([["notFaster", "tom"]]);
  });

  test("oneOldSessionGivesOnlyNoErgPostsAndARecentOneNeverDoes", () => {
    const run = (date: string) => progressLines(input({
      roster: roster({ profiles: [profile("ben", "Ben")], sessions: [erg("ben", date)] }), predictions: preds("ben", pred(104), pred(106)),
    }), TODAY).map((l) => l.kind);
    expect(run("2026-09-04")).toEqual(["noErgPosts"]); // 100 days ago: no faster line, one line
    expect(run("2026-12-03")).toEqual(["notFaster"]); // 10 days ago: no "No erg posts"
  });

  test("noErgPostsLine", () => {
    const lines = progressLines(input({
      roster: roster({
        profiles: [profile("ben", "Ben"), profile("tom", "Tom"), profile("sam", "Sam"), profile("old", "Old")],
        sessions: [erg("tom", "2026-12-01"), erg("old", "2026-09-01")], // Old's last post is 103 days ago
        declaredBests: [{ id: "d", distance_m: 2000, time_ms: 420_000, set_on: "2026-01-01", user_id: "sam" }],
      }),
      predictions: null,
    }), TODAY);
    expect(lines.map((l) => [l.kind, l.rowerId, l.fix, l.text])).toEqual([
      ["noErgPosts", "ben", "addTestScore", "No erg posts"], ["noErgPosts", "old", "addTestScore", "No erg posts"],
    ]);
    expect(lines[0].key).toBe("noErgPosts:ben");
  });

  test("ninetyDaysIsInsideAndNinetyOneIsOut", () => {
    const run = (date: string) => progressLines(input({ roster: roster({ profiles: [profile("ben", "Ben")], sessions: [erg("ben", date)] }), predictions: null }), TODAY).length;
    expect(run("2026-09-14")).toBe(0); // 90 days before 13 Dec
    expect(run("2026-09-13")).toBe(1);
  });

  test("coxNeverListed", () => {
    const cox = { ...member("cox", "Cat Cox"), side: "cox" as const };
    const lines = progressLines(input({
      roster: roster({ profiles: [profile("cox", "Cat Cox")] }), members: [cox], predictions: preds("cox", pred(104), pred(106)),
    }), TODAY);
    expect(lines).toEqual([]);
    expect(fasterTally(input({ roster: roster({ profiles: [profile("cox", "Cat Cox")] }), members: [cox], predictions: preds("cox", pred(104), pred(100)) }), TODAY))
      .toEqual({ faster: 0, counted: 0 });
  });

  test("gettingFasterTotal", () => {
    const profiles = [profile("a", "A"), profile("b", "B"), profile("c", "C")];
    const predictions: SquadPredictions = new Map([
      ...preds("a", pred(104), pred(103)), // -1.0 faster
      ...preds("b", pred(104), pred(104.5)), // +0.5 not faster
      ...preds("c", null, pred(104)), // no start: not counted
    ]);
    const i = input({ roster: roster({ profiles, sessions: profiles.map((p) => erg(p.id, "2026-12-10")) }), predictions });
    expect(fasterTally(i, TODAY)).toEqual({ faster: 1, counted: 2 });
  });

  test("fasterTallyIsNullWithoutPredictions", () => {
    expect(fasterTally(input({ predictions: null }), TODAY)).toBeNull();
  });
});

describe("context fields", () => {
  test("notAnsweredHasTheFirstPracticeAndThePlanningWeekStart", () => {
    const { nextWeek, practice: p } = nextWeekFor(["ben"]);
    const [line] = weekLines(weekData({ members: [member("ben", "Ben Carter")], nextWeek }), TODAY);
    expect(line.aboutDay).toEqual(p.startsAt);
    expect(line.aboutKind).toBe("practice");
    expect(line.openSince).toEqual(at(2026, 12, 7)); // the Monday of TODAY's week
  });

  test("comingLessStartsFourWeeksBack", () => {
    const past = pastFour();
    const data = weekData({ members: [member("amy", "Amy Moss")], practices: past, marks: past.map((p) => mark(p, "amy", "absent")) });
    const line = weekLines(data, TODAY).find((l) => l.kind === "comingLess");
    expect(line?.openSince).toEqual(at(2026, 11, 16));
    expect(line?.aboutDay).toBeUndefined();
  });

  test("boatLinesAreAboutTheirWaterSession", () => {
    const s = { id: "s1", clubId: "c", practiceId: null, eventId: null, title: "Water", startsAt: at(2026, 12, 15, 6, 30), endsAt: at(2026, 12, 15, 8), meetAt: null, plan: null, createdBy: null };
    const [line] = boatLines(weekData({ water: { sessions: [s], boats: [] } }), TODAY);
    expect(line.aboutDay).toEqual(s.startsAt);
    expect(line.aboutKind).toBe("water");
    expect(line.openSince).toBeUndefined();
  });

  test("notFasterStartsFourWeeksBack", () => {
    const [line] = progressLines(input({
      roster: roster({ profiles: [profile("ben", "Ben")], sessions: [erg("ben", "2026-12-10")] }), predictions: preds("ben", pred(104), pred(104.4)),
    }), TODAY);
    expect(line.openSince).toEqual(at(2026, 11, 16));
  });

  test("noErgPostsHasTheLastPostDateOrNever", () => {
    const lines = progressLines(input({
      roster: roster({ profiles: [profile("ben", "Ben"), profile("old", "Old")], sessions: [erg("old", "2026-09-01")] }), predictions: null,
    }), TODAY);
    expect(lines.map((l) => [l.rowerId, l.openSince])).toEqual([["ben", "never"], ["old", at(2026, 9, 1)]]);
  });
});

describe("registers nobody took", () => {
  const ended = (start: Date, o = {}) => practice(start, { endsAt: new Date(start.getTime() + 90 * 60_000), ...o });

  test("aLineFromTwoHoursAfterTheEndForAWeek", () => {
    const p = ended(at(2026, 12, 13, 8));
    const data = weekData({ practices: [p, ended(at(2026, 12, 1, 8)), ended(at(2026, 12, 12, 8), { cancelled: true })] });
    expect(registerLines(data, at(2026, 12, 13, 11))).toEqual([]);
    expect(registerLines(data, at(2026, 12, 13, 11, 30))).toMatchObject([{ kind: "registerNotTaken", fix: "takeRegister", sessionId: p.id, text: "Register not taken" }]);
  });

  test("oneMarkIsARegister", () => {
    const p = ended(at(2026, 12, 12, 8));
    expect(registerLines(weekData({ practices: [p], marks: [mark(p, "ben", "absent")] }), TODAY)).toEqual([]);
  });

  test("lastWeekOnShowListsItsOwnRegistersAndNotOlderOnes", () => {
    const last = ended(at(2026, 12, 2, 8));
    const older = ended(at(2026, 11, 25, 8));
    const data = weekData({ from: at(2026, 11, 30), practices: [last, older], shownWeek: { practices: [last], audiences: {}, responses: {} } });
    expect(registerLines(data, TODAY).map((l) => l.sessionId)).toEqual([last.id]);
  });
});
