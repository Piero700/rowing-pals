import { addsUp, monitorRow, type MonitorRow } from "./monitorRow";
import { midX, midY, sameBox, type Box, type TextObservation } from "./observation";

/*
 * A line-for-line port of the iPhone's MonitorParser.swift and MonitorParser+CloserLook.swift. Change the two together:
 * the reasons behind each rule are written there, beside the photo that asked for it.
 */

export type Field = { value: number | null; confidence: number };
const EMPTY: Field = { value: null, confidence: 0 };

export type MonitorFields = {
  elapsedTimeMs: Field;
  distanceM: Field;
  splitMs: Field;
  rate: Field;
  /** An interval workout's rep distance, from the title ("8x500m/1:00r" is 500). */
  repDistanceM: number | null;
  /** A continuous piece's split rows, each per 500 m. */
  splitRowsMs: number[] | null;
  /** The same rows as read, so a next screen can be joined on. */
  splitRows: MonitorRow[] | null;
  isIntervalWorkout: boolean;
  /** An interval workout's reps as read off this screen, summary left out. */
  repRows: MonitorRow[] | null;
  totalDoesntAddUp: boolean;
};

export type Candidate = { text: string; x: number; confidence: number; box: Box };
type Shapes = { durations: Candidate[]; numbers: Candidate[] };

const allDigits = (text: string) => /^\d+$/.test(text);
const byX = (a: Candidate, b: Candidate) => a.x - b.x;
const same = (a: Candidate, b: Candidate) => a.x === b.x && a.text === b.text;

export const isInterval = (f: MonitorFields) => f.isIntervalWorkout || f.repDistanceM != null;

/** Two of the four readings is enough: glare on a digit or two shouldn't demote a real monitor photo. */
export const looksLikeMonitor = (f: MonitorFields) =>
  [f.elapsedTimeMs, f.distanceM, f.splitMs, f.rate].filter((v) => v.value != null).length >= 2;

export function emptyFields(): MonitorFields {
  return {
    elapsedTimeMs: EMPTY, distanceM: EMPTY, splitMs: EMPTY, rate: EMPTY,
    repDistanceM: null, splitRowsMs: null, splitRows: null, isIntervalWorkout: false, repRows: null, totalDoesntAddUp: false,
  };
}

/** The summary row's time, metres, split and rate, and what the title says. */
export function parse(observations: TextObservation[]): MonitorFields {
  const rows = clusterRows(observations);
  const headerIndex = rows.findIndex(isHeaderRow);
  if (headerIndex < 0) return emptyFields();
  const tableRows = rows.slice(headerIndex + 1);
  const summaryIndex = tableRows.findIndex((row) => candidates(row).length >= 4);
  if (summaryIndex < 0) return emptyFields();

  const all = candidates(tableRows[summaryIndex]);
  const rowsBelow = tableRows.slice(summaryIndex + 1);
  const { durations, numbers } = withoutHeartRate(byShape(all));
  let read: [Field, Field, Field, Field];
  if (durations.length === 2 && numbers.length === 2) {
    read = [
      field(durations[0], parseDurationMs), field(numbers[0], parseDistanceM),
      field(durations[1], parseDurationMs), field(numbers[1], parseRate),
    ];
  } else {
    const columns = columnCentres(rowsBelow);
    if (!columns) return emptyFields();
    read = readByColumn(all, columns);
  }

  const title = rows.slice(0, headerIndex).flat().map((o) => o.text).join(" ");
  const rowNumbers = rowsBelow
    .flatMap((row) => byShape(candidates(row)).numbers)
    .map((c) => parseDistanceM(c.text))
    .filter((n): n is number => n != null);

  return {
    ...emptyFields(),
    elapsedTimeMs: read[0], distanceM: read[1], splitMs: read[2], rate: read[3],
    repDistanceM: repDistanceFromTitle(title) ?? repDistanceFromAmbiguousTitle(title, read[1].value, rowNumbers),
    isIntervalWorkout: isIntervalTitle(title) || rowsBelow.some(isRestRow),
    totalDoesntAddUp: rowsThatDontAddUp(observations).has(headerIndex + 1 + summaryIndex),
  };
}

function isRestRow(row: TextObservation[]): boolean {
  return isRestText([...row].sort((a, b) => a.box.x - b.box.x).map((o) => o.text).join(" "));
}

/** "r50", "r3:00 15", "r :20": the rest under an interval workout's reps. */
export const isRestText = (text: string) => /^[rR]\s*:?\d/.test(text.trim());

/** Makes a screen an interval workout when its rows show reps even though its title didn't read. */
export function withRepsFromRows(fields: MonitorFields, allRows: MonitorRow[]): MonitorFields {
  const result = { ...fields };
  const rows = allRows.filter((r) => !r.isSummary);
  const total = fields.distanceM.value ?? 0;
  const repDistance = equalRepDistance(rows, total);
  if (repDistance == null) return result;
  if (!isInterval(result) && rows.length * repDistance < total && timesAreAlike(rows)) result.isIntervalWorkout = true;
  if (isInterval(result) && result.repDistanceM == null) result.repDistanceM = repDistance;
  return result;
}

/** The one distance every row shares, when there are two or more rows and the total is a whole number of it. */
export function equalRepDistance(rows: MonitorRow[], totalDistanceM: number): number | null {
  const first = rows[0]?.distanceM;
  if (rows.length < 2 || first == null || first <= 0 || !rows.every((r) => r.distanceM === first)) return null;
  if (totalDistanceM <= 0 || totalDistanceM % first !== 0 || totalDistanceM / first < 2) return null;
  return first;
}

function timesAreAlike(rows: MonitorRow[]): boolean {
  const times = rows.map((r) => r.timeMs).filter((t): t is number => t != null);
  if (times.length !== rows.length || times.length === 0) return false;
  const low = Math.min(...times);
  return low > 0 && Math.max(...times) < low * 1.5;
}

/** Every row of the results table: the summary first, then each interval below it. Empty without a header. */
export function intervalRows(observations: TextObservation[]): MonitorRow[] {
  const rows = clusterRows(observations);
  const headerIndex = rows.findIndex(isHeaderRow);
  if (headerIndex < 0) return [];
  const tableRows = rows.slice(headerIndex + 1);
  const summaryIndex = tableRows.findIndex((row) => candidates(row).length >= 4);
  if (summaryIndex < 0) return [];

  const summary = parse(observations);
  const doubtful = rowsThatDontAddUp(observations);
  const result = [monitorRow({
    timeMs: summary.elapsedTimeMs.value, distanceM: summary.distanceM.value, splitMs: summary.splitMs.value,
    rate: summary.rate.value, isSummary: true, doesntAddUp: summary.totalDoesntAddUp,
  })];
  const firstBelow = summaryIndex + 1;
  const rowsBelow = tableRows.slice(firstBelow);
  const columns = columnCentres(rowsBelow);
  rowsBelow.forEach((row, i) => {
    const interval = intervalRow(candidates(row), columns);
    // Judged on what was read: a split changed to match its time adds up now, but the time may be the misread one.
    if (interval) result.push({ ...interval, doesntAddUp: doubtful.has(headerIndex + 1 + firstBelow + i) });
  });
  return result;
}

/** A continuous piece's splits, or null unless there are 2 to 100 and every one read. */
export function splitRows(rows: MonitorRow[]): number[] | null {
  const splits = rows.filter((r) => !r.isSummary).map((r) => r.splitMs);
  if (splits.length < 2 || splits.length > 100) return null;
  return splits.every((s) => s != null && s >= 30_000 && s <= 600_000) ? (splits as number[]) : null;
}

function intervalRow(all: Candidate[], columns: number[] | null): MonitorRow | null {
  let { durations, numbers } = withoutHeartRate(byShape(all));
  let numberCandidate: Candidate | null = null;
  const first = numbers[0];
  if (numbers.length === 3 && durations[0] && first.x < durations[0].x && allDigits(first.text)) {
    const value = Number(first.text);
    if (value >= 1 && value <= 99) {
      numberCandidate = first;
      numbers = numbers.slice(1);
    }
  }
  const number = numberCandidate ? Number(numberCandidate.text) : null;
  if (durations.length === 2 && numbers.length === 2) {
    const time = field(durations[0], parseDurationMs);
    const split = field(durations[1], parseDurationMs);
    return correctedSplit(monitorRow({
      timeMs: time.value, distanceM: parseDistanceM(numbers[0].text), splitMs: split.value,
      rate: parseRate(numbers[1].text), number,
    }), time.confidence, split.confidence);
  }
  if (!columns || all.length < 2) return null;
  const remaining = all.filter((c) => !numberCandidate || !same(c, numberCandidate));
  const [time, distance, split, rate] = readByColumn(remaining, columns);
  if (split.value == null) return null;
  return correctedSplit(monitorRow({
    timeMs: time.value, distanceM: distance.value, splitMs: split.value, rate: rate.value, number,
  }), time.confidence, split.confidence);
}

/** Only a split's misread tenth is ever put back, and only when the split was read no more surely than the time. */
function correctedSplit(row: MonitorRow, timeConfidence: number, splitConfidence: number): MonitorRow {
  const { timeMs, distanceM, splitMs } = row;
  if (addsUp(row) || timeMs == null || distanceM == null || splitMs == null || distanceM <= 0 || splitConfidence > timeConfidence) return row;
  const workedOut = Math.trunc(Math.trunc((timeMs * 500) / distanceM) / 100) * 100;
  if (Math.trunc(workedOut / 1000) !== Math.trunc(splitMs / 1000)) return row;
  const corrected = { ...row, splitMs: workedOut };
  return addsUp(corrected) ? corrected : row;
}

/** Colon-shaped values (time, split) and plain-digit values (metres, rate), each left to right. */
export function byShape(all: Candidate[]): Shapes {
  return {
    durations: all.filter((c) => c.text.includes(":")).sort(byX),
    numbers: all.filter((c) => !c.text.includes(":") && /\d/.test(c.text)).sort(byX),
  };
}

/** The values without the heart-rate column a chest strap adds to the right of the rate. */
function withoutHeartRate(row: Shapes): Shapes {
  if (row.durations.length !== 2) return row;
  const splitX = row.durations[1].x;
  const afterSplit = row.numbers.filter((c) => c.x > splitX && allDigits(c.text));
  if (afterSplit.length === 2) {
    return { durations: row.durations, numbers: row.numbers.filter((c) => !same(c, afterSplit[1])) };
  }
  if (afterSplit.length === 1) {
    const only = afterSplit[0];
    const rate = rateBeforeHeartRate(only.text);
    if (rate) return { durations: row.durations, numbers: row.numbers.map((c) => (same(c, only) ? { ...c, text: rate } : c)) };
    // No stroke rate goes past 70, so a lone number above that is the heart rate.
    if (Number(only.text) > 70) return { durations: row.durations, numbers: row.numbers.filter((c) => !same(c, only)) };
  }
  return row;
}

/** "21138" is 21 s/m with 138 bpm glued on; null unless both halves are believable. */
export function rateBeforeHeartRate(text: string): string | null {
  if (text.length < 4 || text.length > 5 || !allDigits(text)) return null;
  const rate = Number(text.slice(0, 2));
  const heartRate = Number(text.slice(2));
  return rate >= 10 && rate <= 60 && heartRate >= 40 && heartRate <= 230 ? text.slice(0, 2) : null;
}

function columnCentres(rows: TextObservation[][]): number[] | null {
  for (const row of rows) {
    const read = byShape(candidates(row));
    const { durations, numbers } = withoutHeartRate(read);
    if (durations.length !== 2 || numbers.length !== 2) continue;
    const columns = [durations[0].x, numbers[0].x, durations[1].x, numbers[1].x];
    const heartRate = read.numbers.find((c) => !numbers.some((n) => same(n, c)));
    if (heartRate) columns.push(heartRate.x);
    return columns;
  }
  return null;
}

function readByColumn(all: Candidate[], columns: number[]): [Field, Field, Field, Field] {
  const byColumn = new Map<number, Candidate>();
  for (const c of all) {
    let column = 0;
    columns.forEach((x, i) => { if (Math.abs(x - c.x) < Math.abs(columns[column] - c.x)) column = i; });
    const existing = byColumn.get(column);
    if (existing && Math.abs(columns[column] - existing.x) <= Math.abs(columns[column] - c.x)) continue;
    byColumn.set(column, c);
  }
  const shaped = (column: number, colon: boolean) => {
    const c = byColumn.get(column);
    return c && c.text.includes(":") === colon ? c : null;
  };
  const read = (column: number, colon: boolean, parser: (t: string) => number | null) => {
    const c = shaped(column, colon);
    return c ? field(c, parser) : EMPTY;
  };
  const distance = read(1, false, parseDistanceM);
  const split = read(2, true, parseDurationMs);
  const rate = read(3, false, parseRate);
  let time = read(0, true, parseDurationMs);
  const unshaped = shaped(0, false);
  if (time.value == null && unshaped && split.value != null && distance.value != null) {
    const recovered = recoveredTimeMs(unshaped.text, split.value, distance.value);
    if (recovered != null) time = { value: recovered, confidence: RECOVERED_CONFIDENCE };
  }
  return [time, distance, split, rate];
}

/** Under Review's 0.5 line, so a time rebuilt from a reading with no colon is always pointed out. */
export const RECOVERED_CONFIDENCE = 0.4;

/** "5217" back to 5:21.7, only when it agrees with split × metres. */
export function recoveredTimeMs(text: string, splitMs: number, distanceM: number): number | null {
  const digits = text.replace(/\D/g, "");
  if (digits.length !== text.replace(/[\s.,]/g, "").length || digits.length < 4 || digits.length > 6) return null;
  if (splitMs <= 0 || distanceM <= 0) return null;
  const value = Number(digits);
  const tenths = value % 10;
  const seconds = Math.trunc(value / 10) % 100;
  const rest = Math.trunc(value / 1000);
  const hours = digits.length === 6 ? Math.trunc(rest / 100) : 0;
  const minutes = digits.length === 6 ? rest % 100 : rest;
  if (seconds >= 60 || (digits.length === 6 && minutes >= 60)) return null;
  const timeMs = (hours * 3600 + minutes * 60 + seconds) * 1000 + tenths * 100;
  const predicted = Math.trunc((splitMs * distanceM) / 500);
  const allowance = Math.trunc((100 * distanceM) / 500) + 100;
  return timeMs >= predicted - 100 && timeMs <= predicted + allowance ? timeMs : null;
}

/** "3x12:00/3:00r", "8x500m/1:00r", "v3000m/3:00r". */
export const isIntervalTitle = (title: string) => /\d\s*[xX×]\s*:?\d|\/\s*\d*:\d{2}\s*r/.test(title);

/** "200500m/:20r" is 20x500m with the x read as a zero; kept only when the table backs exactly one reading. */
export function repDistanceFromAmbiguousTitle(title: string, totalDistanceM: number | null, rowNumbers: number[]): number | null {
  const readings = new Set<number>();
  for (const match of title.matchAll(/(?<!\d)(\d{5,7})\s*m/g)) {
    const digits = match[1];
    for (const countLength of [1, 2]) {
      if (countLength + 1 >= digits.length || digits[countLength] !== "0" || digits[countLength + 1] === "0") continue;
      const count = Number(digits.slice(0, countLength));
      const distance = Number(digits.slice(countLength + 1));
      if (count < 2 || distance < 100 || distance > 10_000) continue;
      if (totalDistanceM === count * distance || rowNumbers.filter((n) => n === distance).length >= 2) readings.add(distance);
    }
  }
  return readings.size === 1 ? [...readings][0] : null;
}

/** "8x500m/1:00r", "4 x 1000m", "3×2000m"; null for timed reps and single pieces. */
export function repDistanceFromTitle(title: string): number | null {
  const match = /(?<!\d)(\d{1,2})\s*[xX×]\s*(\d{1,2},?\d{3}|\d{3,5})\s*m/.exec(title);
  if (!match) return null;
  const distance = Number(match[2].replace(",", ""));
  return Number(match[1]) >= 2 && distance >= 100 && distance <= 10_000 ? distance : null;
}

/** Only the header row says "meter"; "time" is misread too often to ask for as well. */
export const isHeaderRow = (row: TextObservation[]) => row.some((o) => o.text.toLowerCase().includes("meter"));

/** Groups text into printed rows: words on one line sit within 0.004 of each other, rows more than 0.02 apart. */
export function clusterRows(observations: TextObservation[]): TextObservation[][] {
  const rows: TextObservation[][] = [];
  for (const o of [...observations].sort((a, b) => midY(b.box) - midY(a.box))) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(midY(last[0].box) - midY(o.box)) <= 0.015) last.push(o);
    else rows.push([o]);
  }
  return rows;
}

/** Each observation cut at its spaces, every part placed by where its characters sit in the box. */
export function candidates(row: TextObservation[]): Candidate[] {
  return row.flatMap((o) => {
    const length = Math.max(o.text.length, 1);
    return [...o.text.matchAll(/[^ ]+/g)].flatMap((part) => {
      let offset = part.index;
      return splitMergedSplitAndRate(part[0]).map((text) => {
        const centre = offset + text.length / 2;
        offset += text.length;
        return { text, x: o.box.x + (o.box.width * centre) / length, confidence: o.confidence, box: o.box };
      });
    });
  });
}

/** "1:47.221" is a split with the rate glued on: ["1:47.2", "21"]. */
export function splitMergedSplitAndRate(token: string): string[] {
  const match = /^(\d{0,2}:\d{2}[.,]\d)r?(\d{2})$/.exec(token);
  return match ? [match[1], match[2]] : [token];
}

function field(c: Candidate, parser: (text: string) => number | null): Field {
  const value = parser(c.text);
  return value == null ? EMPTY : { value, confidence: c.confidence };
}

/** "8:33.2", "1:04:50", ":40.7", "1:19,0" and, with its point lost, "1:417". */
export function parseDurationMs(text: string): number | null {
  const parts = text.trim().replace(/,/g, ".").split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  const secondsMs = parseSecondsMs(parts[parts.length - 1]);
  if (secondsMs == null) return null;
  if (parts.length === 3) {
    if (!allDigits(parts[0]) || !allDigits(parts[1]) || Number(parts[1]) >= 60) return null;
    return (Number(parts[0]) * 3600 + Number(parts[1]) * 60) * 1000 + secondsMs;
  }
  if (parts[0] === "") return secondsMs;
  return allDigits(parts[0]) ? Number(parts[0]) * 60_000 + secondsMs : null;
}

function parseSecondsMs(text: string): number | null {
  const parts = text.split(".").filter((p) => p !== "");
  if (parts.length < 1 || parts.length > 2) return null;
  let digits = parts[0];
  let tenth = parts[1] ?? "0";
  if (parts.length === 1 && digits.length === 3) {
    tenth = digits.slice(2);
    digits = digits.slice(0, 2);
  }
  if (!allDigits(digits) || Number(digits) >= 60 || tenth.length !== 1) return null;
  return Number(digits) * 1000 + (allDigits(tenth) ? Number(tenth) : 0) * 100;
}

/** "16,000" or "16000". */
export function parseDistanceM(text: string): number | null {
  const digits = text.replace(/\D/g, "");
  return digits ? Number(digits) : null;
}

const parseRate = parseDistanceM;

// MARK: the closer look

export type TableArea = { region: Box; textHeight: number };
type Sums = { rowIndex: number; time: Candidate; split: Candidate; ways: { distanceM: number; startMs: number }[] };
type Reading = { ms: number; text: string; count: number };

const addUpWith = (row: Sums, timeMs: number, splitMs: number) =>
  row.ways.some((way) => addsUp({ timeMs: timeMs - way.startMs, distanceM: way.distanceM, splitMs }));

function addUp(row: Sums): boolean {
  const timeMs = parseDurationMs(row.time.text);
  const splitMs = parseDurationMs(row.split.text);
  return timeMs != null && splitMs != null && addUpWith(row, timeMs, splitMs);
}

/** Where to look again: the whole table when any row doesn't add up, else null, so a good photo is read once. */
export function tableToReadAgain(observations: TextObservation[]): TableArea | null {
  const rows = sums(observations);
  if (!rows.some((row) => !addUp(row))) return null;
  const cells = rows.flatMap((row) => [row.time.box, row.split.box]);
  const heights = cells.map((c) => c.height).sort((a, b) => a - b);
  const left = Math.max(0, Math.min(...cells.map((c) => c.x)) - 0.03);
  const bottom = Math.max(0, Math.min(...cells.map((c) => c.y)) - 0.015);
  const right = Math.min(1, Math.max(...cells.map((c) => c.x + c.width)) + 0.03);
  const top = Math.min(1, Math.max(...cells.map((c) => c.y + c.height)) + 0.015);
  return {
    region: { x: left, y: bottom, width: right - left, height: top - bottom },
    textHeight: heights[Math.trunc(heights.length / 2)],
  };
}

/** The rows (by their place in `clusterRows`) that all read but can't all be right. */
export function rowsThatDontAddUp(observations: TextObservation[]): Set<number> {
  return new Set(sums(observations)
    .filter((row) => parseDurationMs(row.time.text) != null && parseDurationMs(row.split.text) != null && !addUp(row))
    .map((row) => row.rowIndex));
}

/** Each row that doesn't add up, given the time and split read most often among those that do. A tie changes nothing. */
export function settled(observations: TextObservation[], looks: TextObservation[][]): TextObservation[] {
  const durations = looks.map((look) => byShape(candidates(look)).durations);
  const result = [...observations];
  for (const row of sums(observations)) {
    if (addUp(row)) continue;
    const splits = readingsOf(row.split, durations);
    let best: { time: Reading; split: Reading } | null = null;
    let isTied = false;
    for (const time of readingsOf(row.time, durations)) {
      for (const split of splits) {
        if (!addUpWith(row, time.ms, split.ms)) continue;
        const count = time.count + split.count;
        const bestCount: number = best ? best.time.count + best.split.count : 0;
        if (count > bestCount) {
          best = { time, split };
          isTied = false;
        } else if (count === bestCount) isTied = true;
      }
    }
    if (!best || isTied) continue;
    replace(row.time, best.time, result);
    replace(row.split, best.split, result);
  }
  return result;
}

function sums(observations: TextObservation[]): Sums[] {
  const rows = clusterRows(observations);
  const headerIndex = rows.findIndex(isHeaderRow);
  if (headerIndex < 0) return [];
  const result: Sums[] = [];
  let isPastSummary = false;
  let above: { timeMs: number | null; distanceM: number | null } | null = null;
  for (let index = headerIndex + 1; index < rows.length; index++) {
    const all = candidates(rows[index]);
    const { durations, numbers } = byShape(all);
    const isSummary = !isPastSummary && all.length >= 4;
    if (isSummary) isPastSummary = true;
    if (durations.length !== 2) continue;
    const metres = numbers.find((n) => n.x > durations[0].x && n.x < durations[1].x);
    const distanceM = metres ? parseDistanceM(metres.text) : null;
    if (distanceM != null) {
      const ways = [{ distanceM, startMs: 0 }];
      if (above?.distanceM != null) ways.push({ distanceM: distanceM - above.distanceM, startMs: 0 });
      if (above?.timeMs != null) ways.push({ distanceM, startMs: above.timeMs });
      result.push({ rowIndex: index, time: durations[0], split: durations[1], ways });
    }
    if (isPastSummary && !isSummary) above = { timeMs: parseDurationMs(durations[0].text), distanceM };
  }
  return result;
}

function readingsOf(cell: Candidate, looks: Candidate[][]): Reading[] {
  const found = looks.flatMap((look) => {
    const near = look
      .filter((c) => Math.abs(midY(c.box) - midY(cell.box)) <= cell.box.height / 2 && Math.abs(c.x - cell.x) <= 0.04)
      .sort((a, b) => Math.abs(a.x - cell.x) - Math.abs(b.x - cell.x));
    return near.slice(0, 1);
  });
  const readings: Reading[] = [];
  for (const c of [cell, ...found]) {
    const ms = parseDurationMs(c.text);
    if (ms == null) continue;
    const existing = readings.find((r) => r.ms === ms);
    if (existing) existing.count += 1;
    else readings.push({ ms, text: c.text, count: 1 });
  }
  return readings;
}

function replace(cell: Candidate, reading: Reading, observations: TextObservation[]): void {
  if (parseDurationMs(cell.text) === reading.ms) return;
  const index = observations.findIndex((o) => sameBox(o.box, cell.box) && o.text.includes(cell.text));
  if (index < 0) return;
  const old = observations[index];
  const at = cell.x > midX(cell.box) ? old.text.lastIndexOf(cell.text) : old.text.indexOf(cell.text);
  observations[index] = { ...old, text: old.text.slice(0, at) + reading.text + old.text.slice(at + cell.text.length) };
}
