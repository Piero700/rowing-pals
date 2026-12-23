import { describe, expect, it } from "vitest";
import { join, stitch } from "./joinRows";
import { monitorRow } from "./monitorRow";
import { screenOrder } from "./screenOrder";

/* The iPhone's ScreenOrderTests, and the joining part of NotepadScanTests and DoubtfulRowTests. */

const rep = (seconds: number, number: number | null = null) =>
  monitorRow({ timeMs: seconds * 1000, distanceM: 500, splitMs: seconds * 1000, rate: 28, number });
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => rep(from + i));

describe("screenOrder", () => {
  it("goes by row numbers", () => {
    expect(screenOrder([{ rows: [rep(100, 5), rep(101, 6)] }, { rows: [rep(102, 1), rep(103, 2)] }], true)).toEqual([1, 0]);
  });
  it("goes by running metres or running time on one continuous piece", () => {
    const metres = (m: number) => monitorRow({ timeMs: 110_000, distanceM: m, splitMs: 110_000, rate: 22 });
    expect(screenOrder([{ rows: [3000, 3500, 4000].map(metres) }, { rows: [500, 1000, 1500].map(metres) }, { rows: [2000, 2500].map(metres) }], false)).toEqual([1, 2, 0]);
    const minutes = (m: number) => monitorRow({ timeMs: m * 60_000, distanceM: 1300, splitMs: 115_000, rate: 20 });
    expect(screenOrder([{ rows: [25, 30].map(minutes) }, { rows: [5, 10].map(minutes) }], false)).toEqual([1, 0]);
  });
  it("goes by overlap, even against the time taken", () => {
    expect(screenOrder([{ rows: range(103, 108) }, { rows: range(100, 105) }], true)).toEqual([1, 0]);
    expect(screenOrder([{ rows: range(103, 108), takenAt: 0 }, { rows: range(100, 105), takenAt: 60 }], true)).toEqual([1, 0]);
  });
  it("then by when each photo was taken, then as added", () => {
    expect(screenOrder([{ rows: range(110, 113), takenAt: 30 }, { rows: range(100, 103), takenAt: 0 }], true)).toEqual([1, 0]);
    expect(screenOrder([{ rows: range(110, 113) }, { rows: range(100, 103) }], true)).toEqual([0, 1]);
  });
});

describe("joining screens", () => {
  it("keeps a row seen twice once", () => {
    expect(stitch([range(100, 105), range(103, 108)])).toEqual(range(100, 108));
    expect(join(range(100, 105), range(103, 108)).overlap).toEqual([4, 6]);
  });
  it("lets a second screen clear a row the first misread", () => {
    const row = (ms: number, doesntAddUp = false) => monitorRow({ timeMs: ms, distanceM: 500, splitMs: ms, rate: 28, doesntAddUp });
    const misread = { ...row(103_700, true), timeMs: 102_700 };
    const rows = join([row(98_000), row(108_500), misread], [row(108_500), row(103_700), row(107_000)]).rows;
    expect(rows.map((r) => r.timeMs)).toEqual([98_000, 108_500, 103_700, 107_000]);
    expect(rows.some((r) => r.doesntAddUp)).toBe(false);
  });
});
