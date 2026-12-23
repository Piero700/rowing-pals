import { describe, expect, it } from "vitest";
import {
  intervalRows, isInterval, isRestText, looksLikeMonitor, parse, rateBeforeHeartRate, recoveredTimeMs,
  repDistanceFromAmbiguousTitle, settled, splitMergedSplitAndRate, splitRows, tableToReadAgain, withRepsFromRows, emptyFields,
} from "./monitorParser";
import { monitorRow } from "./monitorRow";
import type { TextObservation } from "./observation";

/* The iPhone's MonitorParserTests, MonitorCloserLookTests, IntervalDetectionTests (reading) and DoubtfulRowTests (reading). */

const at = (text: string, x: number, y: number, width = 0.05): TextObservation =>
  ({ text, box: { x: x - width / 2, y: y - 0.005, width, height: 0.01 }, confidence: 1 });

const dimTable = (summary: TextObservation[]) => [
  at("1500m", 0.29, 0.645), at("ume", 0.326, 0.611), at("meter", 0.384, 0.611), at("1500m", 0.449, 0.611),
  ...summary,
  at("1:07.5", 0.318, 0.575), at("300", 0.394, 0.575), at("1:52.5", 0.451, 0.575), at("20", 0.5, 0.575, 0.023),
  at("1:05.5", 0.317, 0.558), at("600", 0.394, 0.558), at("1:49.1", 0.45, 0.558), at("21", 0.499, 0.558, 0.025),
];
const values = (o: TextObservation[]) => {
  const f = parse(o);
  return [f.elapsedTimeMs.value, f.distanceM.value, f.splitMs.value, f.rate.value];
};

const heartRateTable = (lastRow: TextObservation[] = []) => [
  at("30:06", 0.228, 0.705), at("tirne meter", 0.357, 0.648, 0.188), at("1500m", 0.491, 0.648, 0.091),
  at("30:06.6", 0.273, 0.617, 0.099), at("6526", 0.402, 0.617, 0.081), at("2:18.4", 0.491, 0.616, 0.091), at("17 137", 0.599, 0.618, 0.099),
  at("5:00.0", 0.283, 0.586, 0.086), at("1076", 0.4, 0.586, 0.066), at("2:19.4", 0.492, 0.586, 0.089), at("17 135", 0.603, 0.587, 0.092),
  at("10:00.0", 0.277, 0.56, 0.097), at("1065", 0.4, 0.561, 0.065), at("2:20.8", 0.492, 0.561, 0.086), at("16 129", 0.602, 0.561, 0.089),
  ...lastRow,
];

describe("a heart-rate column", () => {
  it("doesn't stop the four fields reading", () => {
    expect(values(heartRateTable())).toEqual([1_806_600, 6526, 138_400, 17]);
    expect(looksLikeMonitor(parse(heartRateTable()))).toBe(true);
  });
  it("is never taken for the rate", () => {
    const table = heartRateTable([at("30:06.6", 0.284, 0.436, 0.099), at("15 3:40,0", 0.469, 0.436, 0.136), at("142", 0.621, 0.437, 0.049)]);
    expect(parse(table).rate.value).toBe(17);
    const rows = intervalRows(table).filter((r) => !r.isSummary);
    expect(rows.map((r) => r.rate)).toEqual([17, 16, null]);
    expect(rows.map((r) => r.distanceM)).toEqual([1076, 1065, 15]);
    expect(rows[2].splitMs).toBe(220_000);
  });
  it("is split from a rate it was read with", () => {
    expect(["21138", "1899", "21", "6526"].map(rateBeforeHeartRate)).toEqual(["21", "18", null, null]);
    const rows = intervalRows(heartRateTable([at("25:34.1", 0.284, 0.436, 0.099), at("102 2:47.1", 0.469, 0.436, 0.136), at("21138", 0.61, 0.437, 0.08)]));
    expect(rows[rows.length - 1].rate).toBe(21);
  });
});

describe("a damaged summary row", () => {
  it("gets its time back when the colon is lost, marked as unsure", () => {
    const table = dimTable([at("5217", 0.317, 0.593), at("1500", 0.39, 0.594, 0.043), at("1:47.2 21", 0.466, 0.595, 0.087)]);
    expect(values(table)).toEqual([321_700, 1500, 107_200, 21]);
    expect(parse(table).elapsedTimeMs.confidence).toBeLessThan(0.5);
  });
  it("leaves the time empty when the digits disagree with the split", () => {
    expect(values(dimTable([at("5213", 0.317, 0.593), at("1500", 0.39, 0.594, 0.043), at("1:47.2 21", 0.466, 0.595, 0.087)])))
      .toEqual([null, 1500, 107_200, 21]);
  });
  it("separates a split and rate read with no space", () => {
    const table = dimTable([at("5:21.7", 0.317, 0.593), at("1500", 0.39, 0.594, 0.043), at("1:47.221", 0.466, 0.595, 0.087)]);
    expect(values(table)).toEqual([321_700, 1500, 107_200, 21]);
    expect(parse(table).elapsedTimeMs.confidence).toBe(1);
  });
  it("never cuts a real duration", () => {
    expect(splitMergedSplitAndRate("1:47.221")).toEqual(["1:47.2", "21"]);
    for (const t of ["1:47.2", "34:40.1", "1:00:03.7", ":40.7"]) expect(splitMergedSplitAndRate(t)).toEqual([t]);
  });
  it("recovers times only inside the split's window", () => {
    expect(recoveredTimeMs("5217", 107_200, 1500)).toBe(321_700);
    expect(recoveredTimeMs("100037", 138_000, 13_050)).toBe(3_603_700);
    for (const t of ["5213", "5617", "521", "52l7"]) expect(recoveredTimeMs(t, 107_200, 1500)).toBeNull();
  });
});

describe("interval titles", () => {
  it("reads a rep distance when the x was read as a zero", () => {
    const f = parse([
      at("200500m/:20r", 0.344, 0.625, 0.166), at("time meter", 0.4, 0.576, 0.145), at(",500m 5/m", 0.559, 0.584, 0.139),
      at("34:40.1", 0.34, 0.548), at("10000", 0.443, 0.552), at("1:44.0", 0.533, 0.555), at("29", 0.601, 0.557, 0.031),
      at("1:46.5", 0.351, 0.52), at("500", 0.455, 0.525), at("1:46.5", 0.534, 0.528), at("29", 0.603, 0.531, 0.031),
    ]);
    expect([f.repDistanceM, f.distanceM.value]).toEqual([500, 10_000]);
  });
  it("needs the table to back an ambiguous title", () => {
    expect(repDistanceFromAmbiguousTitle("200500m/:20r", 10_000, [])).toBe(500);
    expect(repDistanceFromAmbiguousTitle("200500ml20г", null, [500, 29, 500, 30])).toBe(500);
    expect(repDistanceFromAmbiguousTitle("201000m/2:00r", 2000, [])).toBe(1000);
    expect(repDistanceFromAmbiguousTitle("200500m/:20r", 6000, [1500, 3000])).toBeNull();
    expect(repDistanceFromAmbiguousTitle("10000m", 10_000, [2000, 4000])).toBeNull();
    expect(repDistanceFromAmbiguousTitle("21097m", 21_097, [])).toBeNull();
  });
});

// The closer look: a row's split and rate come in one piece of text, as the recogniser often returns them.
const cell = (text: string, x: number, y: number, width = 0.07): TextObservation =>
  ({ text, box: { x, y: y - 0.01, width, height: 0.02 }, confidence: 1 });
const line = (time: string, metres: string, split: string, rate: string, y: number) =>
  [cell(time, 0.25, y), cell(metres, 0.39, y), cell(`${split} ${rate}`, 0.47, y, 0.14)];
const table = (...rows: TextObservation[][]) => [cell("time meter", 0.27, 0.64, 0.17), ...rows.flat()];
const reps = (time: string, split: string) => table(
  line("34:40.1", "10000", "1:44.0", "29", 0.61), line("1:48.5", "500", "1:48.5", "29", 0.58), line(time, "500", split, "30", 0.55));
const last = <T,>(items: T[]) => items[items.length - 1];

describe("a lost decimal point", () => {
  it("is read as seconds and a tenth", () => {
    expect(values(table(line("37:14.6", "10000", "1:517", "26", 0.61), line("3:52.4", "1000", "1:56.2", "27", 0.58)))).toEqual([2_234_600, 10_000, 111_700, 26]);
    expect(values(table(line("1:01:289", "14017", "2:11.5", "19", 0.61)))[0]).toBe(3_688_900);
  });
  it("never reads sixty seconds or more", () => {
    expect(values(table(line("37:14.6", "10000", "1:717", "26", 0.61)))).toEqual([2_234_600, 10_000, null, 26]);
  });
});

describe("looking again", () => {
  it("isn't needed when the table adds up", () => {
    expect(tableToReadAgain(reps("1:43.7", "1:43.7"))).toBeNull();
    expect(tableToReadAgain(table(line("7:18.1", "2000", "1:49.5", "23", 0.61), line("1:47.4", "500", "1:47.4", "23", 0.58), line("1:51.9", "1000", "1:51.9", "23", 0.55)))).toBeNull();
    expect(tableToReadAgain(table(line("10:00.0", "2214", "2:15.5", "18", 0.61), line("5:00.0", "1092", "2:17.3", "18", 0.58), line("10:00.0", "1122", "2:13.6", "19", 0.55)))).toBeNull();
    expect(tableToReadAgain([cell("Hello", 0.2, 0.5)])).toBeNull();
  });
  it("covers every row but not the header", () => {
    const { region, textHeight } = tableToReadAgain(reps("1:43.3", "1:43.7"))!;
    expect(region.y).toBeLessThan(0.54);
    expect(region.y + region.height).toBeGreaterThan(0.62);
    expect(region.y + region.height).toBeLessThan(0.645);
    expect(region.x).toBeLessThan(0.25);
    expect(region.x + region.width).toBeGreaterThan(0.61);
    expect(textHeight).toBeCloseTo(0.02, 3);
  });
  it("keeps the reading that adds up", () => {
    const closer = reps("1:43,7", "1:43.7");
    expect(last(intervalRows(settled(reps("1:43.3", "1:43.7"), [closer, closer])))).toMatchObject({ timeMs: 103_700, splitMs: 103_700, rate: 30 });
    expect(last(intervalRows(settled(reps("1:43.7", "1:48.7"), [reps("1:43.7", "1:43.7")])))).toMatchObject({ splitMs: 103_700, rate: 30 });
  });
  it("replaces a wrong total time", () => {
    const screen = (total: string) => table(line(total, "2000", "1:43.9", "24", 0.61), line("3:26.8", "1000", "1:43.4", "24", 0.58), line("3:28.9", "1000", "1:44.4", "24", 0.55));
    expect(values(settled(screen("6:55.3"), [screen("6:55.7"), screen("6:55.7")]))[0]).toBe(415_700);
  });
  it("changes nothing when no reading adds up, two tie, or the row is right already", () => {
    const first = reps("1:45.5", "1:46.5");
    expect(settled(first, [first])).toEqual(first);
    expect(settled(first, [reps("1:45.5", "1:45.5"), reps("1:46.5", "1:46.5")])).toEqual(first);
    const right = reps("1:43.7", "1:43.7");
    expect(settled(right, [reps("1:43.3", "1:43.3"), reps("1:43.3", "1:43.3")])).toEqual(right);
  });
});

describe("intervals", () => {
  it("knows a rest row", () => {
    for (const t of ["r50", "r621", "r3:00 15", " r :20"]) expect(isRestText(t)).toBe(true);
    for (const t of ["1:47.4", "500", "meter"]) expect(isRestText(t)).toBe(false);
  });
  it("are found from the rest row when the title didn't read", () => {
    const screen = [
      at("time", 0.32, 0.61), at("meter", 0.39, 0.61),
      at("17:25.0", 0.32, 0.58), at("5000", 0.39, 0.58), at("1:44.5", 0.45, 0.58), at("24", 0.5, 0.58),
      at("1:44.0", 0.32, 0.55), at("500", 0.39, 0.55), at("1:44.0", 0.45, 0.55), at("24", 0.5, 0.55),
      at("1:43.0", 0.32, 0.52), at("500", 0.39, 0.52), at("1:43.0", 0.45, 0.52), at("25", 0.5, 0.52), at("r700", 0.32, 0.49),
    ];
    expect(isInterval(parse(screen))).toBe(true);
    expect(isInterval(parse(screen.slice(0, -1)))).toBe(false);
  });
  it("are found from reps of one distance, never from a continuous piece", () => {
    const total = (distanceM: number) => ({ ...emptyFields(), distanceM: { value: distanceM, confidence: 1 } });
    const row = (timeMs: number, distanceM: number) => monitorRow({ timeMs, distanceM, splitMs: 110_000, rate: 23 });
    const read = withRepsFromRows(total(5000), Array.from({ length: 8 }, (_, i) => row(100_000 + i * 100, 500)));
    expect([isInterval(read), read.repDistanceM]).toEqual([true, 500]);
    expect(isInterval(withRepsFromRows(total(2000), [500, 1000, 1500, 2000].map((m) => row(110_000, m))))).toBe(false);
    expect(isInterval(withRepsFromRows(total(2000), [1, 2, 3, 4].map(() => row(110_000, 500))))).toBe(false);
    expect(isInterval(withRepsFromRows(total(6000), [300_000, 600_000, 900_000].map((t) => row(t, 1000))))).toBe(false);
  });
});

describe("rows that don't add up", () => {
  const screen = (...rows: string[][]) => [cell("meter", 0.39, 0.64),
    ...rows.flatMap((r, i) => r.map((text, j) => cell(text, [0.25, 0.39, 0.47, 0.57][j], 0.61 - 0.03 * i)))];
  const marks = (...rows: string[][]) => intervalRows(screen(...rows)).map((r) => r.doesntAddUp);
  it("are marked", () => {
    expect(marks(["3:30.2", "1000", "1:45.1", "29"], ["1:45.5", "500", "1:46.5", "29"], ["1:43.7", "500", "1:43.7", "30"])).toEqual([false, true, false]);
    expect(parse(screen(["6:55.3", "2000", "1:43.9", "24"], ["3:26.8", "1000", "1:43.4", "24"])).totalDoesntAddUp).toBe(true);
    expect(parse(screen(["6:55.7", "2000", "1:43.9", "24"], ["3:26.8", "1000", "1:43.4", "24"])).totalDoesntAddUp).toBe(false);
  });
  it("stay marked when the split was put right from the time", () => {
    const rows = intervalRows(screen(["3:32.2", "1000", "1:46.1", "29"], ["1:48.5", "500", "1:48.5", "29"], ["1:43.3", "500", "1:43.7", "30"]));
    expect(last(rows).splitMs).toBe(103_300);
    expect(rows.map((r) => r.doesntAddUp)).toEqual([false, false, true]);
  });
  it("aren't running totals, or rows under one that didn't all read", () => {
    expect(marks(["3:39.3", "1000", "1:49.6", "23"], ["1:47.4", "500", "1:47.4", "23"], ["1:51.9", "1000", "1:51.9", "23"])).not.toContain(true);
    expect(marks(["10:00.0", "2214", "2:15.5", "18"], ["5:00.0", "1092", "2:17.3", "18"], ["10:00.0", "1122", "2:13.6", "19"])).not.toContain(true);
    expect(marks(["5217", "1500", "1:47.2", "21"], ["1:07.5", "300", "1:52.5", "20"], ["1:05.5", "600", "1:49.1", "21"])).toEqual([false, false, false]);
    expect(last(marks(["25:00.0", "5397", "2:18.9", "17"], ["15:00.0", "3305", "2:16.1", "17"], ["20:00.0", "–", "2:21.2", "17"], ["25:00.0", "1030", "2:25.6", "17"]))).toBe(false);
  });
});

describe("splitRows", () => {
  it("needs every row's split", () => {
    const row = (splitMs: number | null) => monitorRow({ splitMs });
    expect(splitRows([monitorRow({ isSummary: true }), row(107_400), row(111_900)])).toEqual([107_400, 111_900]);
    expect(splitRows([row(107_400), row(null)])).toBeNull();
    expect(splitRows([row(107_400)])).toBeNull();
  });
});
