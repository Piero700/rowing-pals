// Copied from Rowing PalsTests/NotepadRulesTests.swift, same names. Every case is here; the scanning join has its own
// Swift file (NotepadScanTests.swift), which stays with the iPhone.
import { describe, expect, it } from "vitest";
import { entryFrom, millisecondsFromEntry } from "../../rules/durationEntry";
import type { WorkoutPiece } from "./calendarTypes";
import {
  addingColumn, addingRow, canAddBlock, cell, rowStatus, decodeBlock, encodeBlock, entry, fadeText, fadeWindow, grouped, maxBlocks,
  maxTableColumns, maxTableRows, metresAt, modes, moved, newTable, newText, next, ordered, piecesOf, rate, reps, shortName,
  splitLabels, summary, timeAt, type Cell, type NotepadBlock, type NotepadScore,
} from "./notepadRules";

const piece = (o: Partial<WorkoutPiece>): WorkoutPiece =>
  ({ kind: "distance", value: 2000, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null, ...o });
const workout = "w";
const [a, b, c, d] = ["a", "b", "c", "d"];
const twoK = piece({ kind: "distance", value: 2000, reps: 3 });
const tenMinutes = piece({ kind: "time", value: 600_000, reps: 2 });
const noted = (splitMs: number): Cell => ({ kind: "noted", splitMs });
const empty: Cell = { kind: "empty" };
const satOut: Cell = { kind: "satOut" };

const score = (rower: string, rep: number, split: number | null = 104_600, isSatOut = false): NotepadScore => ({
  workoutId: workout, userId: rower, pieceIndex: rep, splitMs: isSatOut ? null : split, timeMs: null, distanceM: null,
  rate: null, satOut: isSatOut, source: "typed", splits500Ms: null,
});

describe("NotepadRules: columns", () => {
  it("everyRepIsAColumn", () => {
    const all = reps([twoK, piece({ kind: "distance", value: 500, reps: 1 })]);
    expect(all).toHaveLength(4);
    expect(all[2]?.value).toBe(2000);
    expect(all[3]?.value).toBe(500);
  });
  it("aWorkoutWithoutPiecesStillHasOneColumn", () => {
    const all = reps([]);
    expect(all).toHaveLength(1);
    expect(all[0]).toBeNull();
  });
});

describe("NotepadRules: boxes", () => {
  it("aPostWinsOverWhatACoachTyped", () => {
    expect(cell(score(a, 0, 103_000), 104_000)).toEqual({ kind: "posted", splitMs: 104_000 });
    expect(cell(score(a, 0, null, true), 104_000)).toEqual({ kind: "posted", splitMs: 104_000 });
    expect(cell(score(a, 0, 103_000), null)).toEqual(noted(103_000));
    expect(cell(score(a, 0, null, true), null)).toEqual(satOut);
    expect(cell(null, 104_000)).toEqual({ kind: "posted", splitMs: 104_000 });
    expect(cell(null, null)).toEqual(empty);
  });
  it("aRowersStatusCountsPostsAndTypedScoresTogether", () => {
    const posted: Cell = { kind: "posted", splitMs: 104_000 };
    expect(rowStatus([posted, noted(103_000)], true, true, true)).toEqual({ kind: "done" });
    // Sitting one out after rowing the rest is still done; sitting them all out isn't.
    expect(rowStatus([posted, satOut], true, true, true)).toEqual({ kind: "done" });
    expect(rowStatus([satOut, satOut], true, false, true)).toEqual({ kind: "satOut" });
    expect(rowStatus([noted(103_000), empty, empty], true, false, false)).toEqual({ kind: "partly", completed: 1, total: 3 });
    expect(rowStatus([empty, empty], true, false, false)).toEqual({ kind: "notYet" });
    expect(rowStatus([empty, empty], true, false, true)).toEqual({ kind: "absent" });
    // A post too short for any piece isn't absent, and a session with no pieces is done by any post.
    expect(rowStatus([empty, empty], true, true, true)).toEqual({ kind: "partly", completed: 0, total: 2 });
    expect(rowStatus([empty], false, true, true)).toEqual({ kind: "done" });
  });
});

describe("NotepadRules: Next", () => {
  it("nextWalksDownTheErgsOnTheSamePiece", () => {
    expect(next({ rowerId: a, rep: 1 }, [a, b, c], 3, () => empty)).toEqual({ rowerId: b, rep: 1 });
  });
  it("nextSkipsAnyoneSatOutOnThatPiece", () => {
    expect(next({ rowerId: a, rep: 0 }, [a, b, c], 3, (s) => (s.rowerId === b ? satOut : empty))).toEqual({ rowerId: c, rep: 0 });
  });
  it("nextStillStopsOnAFilledBoxOnTheSamePiece", () => {
    // Walking the line, the coach may want to correct a number already there.
    const at = (s: { rowerId: string }): Cell => (s.rowerId === b ? noted(104_000) : empty);
    expect(next({ rowerId: a, rep: 0 }, [a, b], 2, at)).toEqual({ rowerId: b, rep: 0 });
  });
  it("nextSkipsAnyoneWhosePostHasThePiece", () => {
    const at = (s: { rowerId: string }): Cell => (s.rowerId === b ? { kind: "posted", splitMs: 104_000 } : empty);
    expect(next({ rowerId: a, rep: 0 }, [a, b, c], 2, at)).toEqual({ rowerId: c, rep: 0 });
  });
  it("afterTheLastErgNextGoesToTheFirstEmptyBoxOfTheNextPiece", () => {
    const filled = new Set([a, b]);
    const at = (s: { rowerId: string; rep: number }) => (s.rep === 1 && filled.has(s.rowerId) ? noted(104_000) : empty);
    expect(next({ rowerId: d, rep: 0 }, [a, b, c, d], 3, at)).toEqual({ rowerId: c, rep: 1 });
  });
  it("nextSkipsAPieceWithNoEmptyBoxesAndSatOutRowers", () => {
    const at = (s: { rowerId: string; rep: number }): Cell => {
      if (s.rep === 1) return noted(104_000);
      if (s.rep === 2 && s.rowerId === a) return satOut;
      return empty;
    };
    expect(next({ rowerId: b, rep: 0 }, [a, b], 3, at)).toEqual({ rowerId: b, rep: 2 });
  });
  it("nextIsNilWhenThePageIsFull", () => {
    expect(next({ rowerId: b, rep: 1 }, [a, b], 2, () => noted(104_000))).toBeNull();
  });
});

describe("NotepadRules: erg order", () => {
  it("placedRowersComeFirstThenEveryoneElseByName", () => {
    const rowers = [{ id: a, name: "Will Ng" }, { id: b, name: "Ben Carter" }, { id: c, name: "Ollie Hart" }, { id: d, name: "Amy Moss" }];
    expect(ordered(rowers, [c, "gone", a, c])).toEqual([c, a, d, b]);
  });
  it("movingARowerDownAndUp", () => {
    const rowers = [a, b, c, d];
    expect(moved(rowers, [0], 3)).toEqual([b, c, a, d]);
    expect(moved(rowers, [3], 0)).toEqual([d, a, b, c]);
    expect(moved(rowers, [1], 4)).toEqual([a, c, d, b]);
  });
  it("shortNames", () => {
    expect(shortName("Ollie Hart")).toBe("Ollie H.");
    expect(shortName("Nina de la Cruz")).toBe("Nina C.");
    expect(shortName("Priya")).toBe("Priya");
  });
});

describe("NotepadRules: typing a score", () => {
  it("aDistancePieceTakesTheSplitOrTheTime", () => {
    expect(modes(twoK)).toEqual(["split", "time"]);
    expect(modes(tenMinutes)).toEqual(["split", "metres"]);
    expect(modes(null)).toEqual(["split"]);
  });
  it("aTimeOffTheMonitorBecomesTheSplit", () => {
    // 6:58.4 for 2,000m is 1:44.6 /500m.
    expect(entry(418_400, "time", twoK)).toEqual({ splitMs: 104_600, timeMs: 418_400, distanceM: null });
  });
  it("metresInATimedPieceBecomeTheSplit", () => {
    // 2,830m in 10:00 is 1:46.0 /500m.
    const e = entry(2830, "metres", tenMinutes);
    expect(e?.splitMs).toBe(106_000);
    expect(e?.distanceM).toBe(2830);
  });
  it("aSplitIsKeptToTheTenth", () => {
    expect(entry(104_600, "split", twoK)?.splitMs).toBe(104_600);
    expect(entry(104_640, "split", null)?.splitMs).toBe(104_600);
  });
  it("impossibleSplitsAreRefused", () => {
    expect(entry(29_000, "split", twoK)).toBeNull();
    expect(entry(601_000, "split", twoK)).toBeNull();
    expect(entry(0, "split", twoK)).toBeNull();
    // A time typed for a timed piece has no distance to divide by.
    expect(entry(418_400, "time", tenMinutes)).toBeNull();
  });
  it("typedThroughDurationEntryAsTheCoachWouldTypeIt", () => {
    // 1 4 4 . 6 on the keyboard (decisions 53, 56), through the web's DurationField entry.
    const ms = millisecondsFromEntry(entryFrom("144.6", true));
    expect(ms).not.toBeNull();
    expect(entry(ms ?? 0, "split", twoK)?.splitMs).toBe(104_600);
  });
  it("rates", () => {
    expect(rate("27")).toBe(27);
    expect(rate("")).toBeNull();
    expect(rate("9")).toBeNull();
    expect(rate("80")).toBeNull();
  });
});

describe("NotepadRules: blocks", () => {
  it("aNewTableHasHeadingsAndTwoRows", () => {
    const table = newTable();
    expect(table.kind).toBe("table");
    expect(table.cells).toHaveLength(3);
    expect(table.cells[0]).toEqual(["Rower", "Technique", "Next time"]);
  });
  it("columnsStopAtFive", () => {
    let table = addingColumn(newTable());
    expect(table.cells[0].at(-1)).toBe("Column 4");
    expect(table.cells[1]).toHaveLength(4);
    table = addingColumn(addingColumn(table));
    expect(table.cells[0]).toHaveLength(maxTableColumns);
  });
  it("rowsStopAtFifty", () => {
    let table = newTable();
    for (let i = 0; i < 60; i++) table = addingRow(table);
    expect(table.cells.length - 1).toBe(maxTableRows);
    expect(table.cells.at(-1)).toHaveLength(3);
  });
  it("aPageHoldsUpToThirtyBlocks", () => {
    const full = Array.from({ length: maxBlocks }, () => newText());
    expect(canAddBlock(full)).toBe(false);
    expect(canAddBlock(full.slice(0, -1))).toBe(true);
  });
  it("blocksRoundTripThroughTheirStoredShape", () => {
    const blocks: NotepadBlock[] = [{ ...newText(), text: "Ratio!" }, newTable()];
    const json = JSON.stringify(blocks.map(encodeBlock));
    const back = (JSON.parse(json) as unknown[]).map(decodeBlock);
    expect(back).toEqual(blocks);
    expect(json).not.toContain("\"cells\":[]");
  });
});

describe("NotepadRules: reps come from the pieces, never the title", () => {
  it("theTitleNeverDecidesTheReps", () => {
    // A title like "4 x 500m" with no pieces added is one column (user, 2026-11-05).
    expect(piecesOf([], "4 x 500m", null)).toEqual([]);
    expect(reps(piecesOf([], "4 x 500m", null))).toHaveLength(1);
    // The pieces added with Pieces decide them.
    const fourBy500 = [piece({ kind: "distance", value: 500, reps: 4 })];
    expect(reps(piecesOf(fourBy500, "Steady state", null))).toHaveLength(4);
  });
});

describe("NotepadRules: many pieces, timed pieces and tests (NP3)", () => {
  it("theSummaryCountsAveragesAndFindsTheBest", () => {
    const s = summary([104_000, null, 106_000, 102_000, null, 104_100]);
    expect(s.done).toBe(4);
    expect(s.total).toBe(6);
    expect(s.averageMs).toBe(104_000);
    expect(s.bestMs).toBe(102_000);
  });
  it("fadeIsTheLastFiveAgainstTheFirstFive", () => {
    // 20 pieces: the first five at 1:40.0, the last five at 1:42.5.
    const splits = [...Array(5).fill(100_000), ...Array(10).fill(101_000), ...Array(5).fill(102_500)] as number[];
    expect(summary(splits).fadeMs).toBe(2500);
    expect(fadeWindow(20)).toBe(5);
  });
  it("aShortWorkoutsFadeComparesHalves", () => {
    expect(fadeWindow(6)).toBe(3);
    expect(fadeWindow(1)).toBe(0);
    expect(summary([100_000, 100_000, 100_000, 99_000, 99_000, 99_000]).fadeMs).toBe(-1000);
    expect(summary([100_000]).fadeMs).toBeNull();
  });
  it("fadeIgnoresPiecesNotRowed", () => {
    const splits = [100_000, null, null, null, null, null, null, null, null, 101_600];
    expect(summary(splits).fadeMs).toBe(1600);
    expect(summary(Array(10).fill(null)).fadeMs).toBeNull();
  });
  it("fadeText", () => {
    expect(fadeText(2100)).toBe("+2.1");
    expect(fadeText(-400)).toBe("−0.4");
    expect(fadeText(0)).toBe("±0.0");
  });
  it("aTimedPieceShowsItsMetres", () => {
    // 10:00 at 2:00.0 /500m is 2,500 m.
    expect(metresAt(120_000, tenMinutes)).toBe(2500);
    expect(metresAt(120_000, twoK)).toBeNull();
    // 2,000 m at 1:45.0 is 7:00.0.
    expect(timeAt(105_000, twoK)).toBe(420_000);
    expect(timeAt(105_000, tenMinutes)).toBeNull();
  });
  it("splitTilesAreLabelledByDistance", () => {
    const one2k = piece({ kind: "distance", value: 2000 });
    expect(splitLabels(4, one2k)).toEqual(["500 m", "1,000 m", "1,500 m", "2,000 m"]);
    expect(splitLabels(3, null)).toEqual(["1", "2", "3"]);
    expect(grouped(10_000)).toBe("10,000");
    expect(grouped(999)).toBe("999");
  });
});
