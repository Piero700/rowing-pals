// Copied from Rowing PalsTests/NotebookRulesTests.swift, same names: which workouts get a page, a page's rows (the rower's
// own post winning over a typed score, erg order, the squad filter), its averages and against-target figures, one rower's line,
// and which noted scores reach the rower's Feed.
import { describe, expect, it } from "vitest";
import type { CoachWorkout, WorkoutPiece } from "./calendarTypes";
import {
  deltaText, hasPage, isAllSatOut, isTestPage, lines, page, rowAverage, rowAverageDelta, sourcesText, squadAverage,
  squadAverageDelta, squadMetres, squadSplits, statusOf, summary, type NotebookRower, type NotebookSource,
} from "./notebookRules";
import { piecesOf, piecesOfWorkout, reps, rowerCardSince, rowerCards, type CoachNotedScores, type CoachNotepad, type NotepadScore } from "./notepadRules";
import type { WorkoutLinkedSession } from "./workoutRules";

const [a, b, c] = ["a", "b", "c"];
const rowers: NotebookRower[] = [{ id: a, name: "Amy M." }, { id: b, name: "Ben C." }, { id: c, name: "Cal D." }];
const threeByTwoK: WorkoutPiece[] = [{ kind: "distance", value: 2000, reps: 3, restMs: null, rateMin: null, rateMax: null, splitMs: null }];
let nextId = 0;

const workout = (day = "2026-10-28", o: { title?: string; testKey?: string | null; pieces?: WorkoutPiece[] } = {}): CoachWorkout => ({
  id: `w${++nextId}`, clubId: "club", createdBy: null, title: o.title ?? "3 × 2,000m", workoutDate: day, startTime: "17:30:00",
  description: null, zone: "AT", testKey: o.testKey ?? null, pieces: o.pieces ?? threeByTwoK, audience: "club",
});

const session = (rower: string, splits: number[], w: CoachWorkout): WorkoutLinkedSession => ({
  userId: rower, workoutId: w.id,
  segments: splits.map((split, i) => ({
    sessionDate: w.workoutDate, position: i, label: "main", distanceM: 2000, timeMs: split * 4, splitMs: split, rate: 27, repDistanceM: null,
  })),
});

const score = (rower: string, rep: number, split: number | null, w: CoachWorkout, satOut = false): NotepadScore => ({
  workoutId: w.id, userId: rower, pieceIndex: rep, splitMs: satOut ? null : split, timeMs: null, distanceM: null, rate: null,
  satOut, source: "typed", splits500Ms: null,
});

const source = (w: CoachWorkout, o: { sessions?: WorkoutLinkedSession[]; scores?: NotepadScore[]; notepad?: CoachNotepad; audience?: string[] } = {}): NotebookSource => ({
  workout: w, pieces: piecesOfWorkout(w), audience: new Set(o.audience ?? [a, b, c]),
  sessions: o.sessions ?? [], notepad: o.notepad ?? null, scores: o.scores ?? [],
});

describe("NotebookRules: which erg sessions get a page", () => {
  it("aWorkoutWithNothingOnItHasNoPage", () => {
    expect(hasPage(source(workout()))).toBe(false);
    const w = workout();
    expect(hasPage(source(w, { sessions: [session(a, [104_000], w)] }))).toBe(true);
    expect(hasPage(source(w, { scores: [score(a, 0, 104_000, w)] }))).toBe(true);
  });
});

describe("NotebookRules: a page", () => {
  it("aPostWinsOverATypedScoreAndSourcesAreCountedOnce", () => {
    const w = workout();
    const p = page(source(w, {
      sessions: [session(a, [104_000, 105_000, 106_000], w), session(b, [103_000], w)],
      scores: [score(b, 0, 99_000, w), score(b, 1, 101_000, w), score(c, 0, null, w, true), score(c, 1, null, w, true), score(c, 2, null, w, true)],
    }), rowers);
    const amy = p.rows.find((r) => r.rowerId === a)!;
    const ben = p.rows.find((r) => r.rowerId === b)!;
    expect(amy.splits).toEqual([104_000, 105_000, 106_000]);
    expect(rowAverage(amy)).toBe(105_000);
    expect(ben.splits).toEqual([103_000, 101_000, null]);
    expect(statusOf(p, amy, true)).toEqual({ kind: "done" });
    expect(statusOf(p, ben, true)).toEqual({ kind: "partly", completed: 2, total: 3 });
    expect(isAllSatOut(p.rows.find((r) => r.rowerId === c)!)).toBe(true);
    expect(sourcesText(p)).toBe("1 posted · 1 typed · 1 sat out");
  });

  it("rowsFollowTheSavedErgOrderThenNames", () => {
    const w = workout();
    const notepad: CoachNotepad = { workoutId: w.id, clubId: w.clubId, blocks: [], notes: "Rates high.", rowerOrder: [c, a] };
    const p = page(source(w, { notepad }), rowers);
    expect(p.rows.map((r) => r.rowerId)).toEqual([c, a, b]);
    expect(p.notes).toBe("Rates high.");
  });

  it("aSquadShowsOnlyItsRowers", () => {
    expect(page(source(workout()), rowers, new Set([b])).rows.map((r) => r.rowerId)).toEqual([b]);
    // Rowers not in the workout never show, whatever the squad.
    expect(page(source(workout(), { audience: [a] }), rowers).rows.map((r) => r.rowerId)).toEqual([a]);
  });

  it("squadAveragesAndAgainstTarget", () => {
    const w = workout();
    const p = page(source(w, {
      sessions: [session(a, [104_000, 104_000, 104_000], w), session(b, [100_000, 100_000, 100_000], w)],
    }), rowers, null, () => 102_000);
    expect(squadSplits(p)).toEqual([102_000, 102_000, 102_000]);
    expect(squadAverage(p)).toBe(102_000);
    expect(rowAverageDelta(p.rows.find((r) => r.rowerId === a)!)).toBe(2000);
    expect(rowAverageDelta(p.rows.find((r) => r.rowerId === b)!)).toBe(-2000);
    expect(squadAverageDelta(p)).toBe(0);
    expect(deltaText(2000)).toBe("+2.0");
    expect(deltaText(-1500)).toBe("−1.5");
  });

  it("aTestPageShowsTheTime", () => {
    const w = workout("2026-10-28", { title: "2k test", testKey: "2k", pieces: [] });
    const p = page(source(w, { scores: [score(a, 0, 105_000, w)] }), rowers);
    expect(isTestPage(p)).toBe(true);
    expect(p.rows.find((r) => r.rowerId === a)?.timeMs).toBe(420_000);
    expect(p.rows.find((r) => r.rowerId === b)?.timeMs).toBeNull();
  });

  it("aTypedTimeNeverShowsBesideAPostedSplit", () => {
    const w = workout("2026-10-28", { title: "2k test", testKey: "2k", pieces: [] });
    const p = page(source(w, { sessions: [session(a, [105_000], w)], scores: [{ ...score(a, 0, 100_000, w), timeMs: 400_000 }] }), rowers);
    expect(p.rows[0].splits).toEqual([105_000]);
    expect(p.rows[0].timeMs).toBe(420_000);
  });

  it("aTimedTestsAverageIsToTheMetre", () => {
    const w = workout("2026-10-28", { title: "30min", testKey: "30min", pieces: [] });
    const p = page(source(w, { scores: [{ ...score(a, 0, 120_000, w), distanceM: 7501 }, { ...score(b, 0, 118_000, w), distanceM: 7634 }] }), rowers);
    expect(squadMetres(p)).toBe(7568);
  });
});

describe("NotebookRules: one rower’s line", () => {
  it("aRowersLineIsNewestFirstAndTodayIsntCounted", () => {
    const old = workout("2026-10-21"), recent = workout("2026-10-28"), today = workout("2026-11-05");
    const pages = [
      page(source(old, { sessions: [session(a, [106_000, 106_000, 106_000], old)] }), rowers, null, () => 105_000),
      page(source(recent, { scores: [score(a, 0, 99_000, recent)] }), rowers, null, () => 100_000),
      page(source(today, { scores: [score(a, 0, 90_000, today)] }), rowers),
    ];
    const line = lines(a, pages, new Set([today.id]));
    expect(line.map((l) => l.page.workout.workoutDate)).toEqual(["2026-11-05", "2026-10-28", "2026-10-21"]);
    expect(line[0].isToday).toBe(true);
    const s = summary(line);
    expect(s.done).toBe(2);
    expect(s.of).toBe(2);
    // +1.0 on the old page, −1.0 on the recent one.
    expect(s.averageDelta).toBe(0);
    // Today's 1:30.0 is still being written, so the fastest is 1:39.0.
    expect(s.fastestMs).toBe(99_000);
  });
});

describe("NotebookRules: the rower’s Feed card", () => {
  const card = (day: string, splits: (number | null)[]): CoachNotedScores => ({
    workoutId: `card-${day}`, title: "3 × 2,000m", workoutDate: day, pieces: threeByTwoK, testKey: null, coachName: "Tom Ashworth",
    clubName: "UEA Boat Club", erg: 3, scores: splits.map((s, i) => ({ index: i, splitMs: s, satOut: s === null })), postedAverageMs: null,
  });

  it("aCardShowsForThreeDaysAfterTheWorkout", () => {
    const since = rowerCardSince(new Date(2026, 10, 5, 12));
    expect(since).toBe("2026-11-02");
    const cards = [card("2026-11-05", [103_500]), card("2026-11-02", [104_000]), card("2026-11-01", [104_000]), card("2026-11-06", [104_000])];
    expect(rowerCards(cards, "2026-11-05", since).map((x) => x.workoutDate)).toEqual(["2026-11-05", "2026-11-02"]);
  });
  it("aCardNeedsAtLeastOneSplit", () => {
    const cards = [card("2026-11-05", [null, null]), card("2026-11-04", [null, 104_000])];
    expect(rowerCards(cards, "2026-11-05", "2026-11-02").map((x) => x.workoutDate)).toEqual(["2026-11-04"]);
  });
  it("aCardsPiecesComeFromItsWorkout", () => {
    expect(reps(piecesOf([], "4 x 500m", null))).toHaveLength(1);
    expect(piecesOf([], "2k test", "2k")[0]?.value).toBe(2000);
    expect(reps(piecesOf(threeByTwoK, "anything", null))).toHaveLength(3);
  });
});
