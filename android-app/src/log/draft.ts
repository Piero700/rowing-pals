import type { Field as ReadField, MonitorFields } from "@/monitor/monitorParser";
import { equalRepDistance, isInterval as readsAsInterval } from "@/monitor/monitorParser";
import type { MonitorRow } from "@/monitor/monitorRow";
import { stitch } from "@/monitor/joinRows";
import { screenOrder } from "@/monitor/screenOrder";
import { newId } from "@/lib/ids";

/* A port of the iPhone's DraftSegment: one piece on Review, before it is posted. Nothing here changes a piece in place. */

export type PieceLabel = "warmup" | "main" | "cooldown" | "extra";
export const PIECE_LABELS: readonly { value: PieceLabel; name: string }[] = [
  { value: "warmup", name: "Warm-up" }, { value: "main", name: "Main" }, { value: "cooldown", name: "Cool-down" }, { value: "extra", name: "Extra" },
];
export type PieceField = "distance" | "time" | "split" | "rate";
/** A photo on this phone. `storedPath` is set when a post being edited already has it. */
export type DraftPhoto = { uri: string; storedPath?: string };
export type DraftScreen = { photos: DraftPhoto[]; rows: MonitorRow[]; takenAt: number | null };
/** `rate` is 0 where the monitor's rate didn't read. */
export type Rep = { distanceM: number; timeMs: number; rate: number };

export type Piece = {
  id: string;
  label: PieceLabel;
  /** Its screens in workout order. Empty for a typed-in piece. */
  screens: DraftScreen[];
  distanceM: number;
  timeMs: number;
  splitMs: number;
  rate: number;
  ocrConfidence: number;
  /** Not read, or read without much confidence: worth a check, never an error. */
  lowConfidence: PieceField[];
  wasEdited: boolean;
  repDistanceM: number | null;
  isInterval: boolean;
  /** The rower has said whether it was intervals or one piece. */
  intervalAnswered: boolean;
  repRows: MonitorRow[];
  splitRows: MonitorRow[];
  /** The reps as corrected; null until one is changed. */
  editedReps: Rep[] | null;
  /** A post being edited whose numbers already differed from its photos. */
  alreadyEdited: boolean;
  /** A post being edited: its splits as posted, kept until its screens or its kind change, because the rows they came from aren't stored. */
  keptSplits: number[] | null;
  read: { distanceM: number | null; timeMs: number | null; rate: number; doesntAddUp: boolean };
};

export const splitFor = (distanceM: number, timeMs: number) => (distanceM > 0 && timeMs > 0 ? Math.round(timeMs / (distanceM / 500)) : 0);
/** The time a split takes over a distance, to the tenth: 1:45.0 over 2,000m is 7:00.0. */
export const timeFor = (splitMs: number, distanceM: number) => (splitMs > 0 && distanceM > 0 ? Math.round((splitMs * distanceM) / 500 / 100) * 100 : 0);
export const distanceFor = (timeMs: number, splitMs: number) => (timeMs > 0 && splitMs > 0 ? Math.round((timeMs / splitMs) * 500) : 0);

export function typedPiece(label: PieceLabel): Piece {
  return {
    id: newId(), label, screens: [], distanceM: 0, timeMs: 0, splitMs: 0, rate: 0, ocrConfidence: 0, lowConfidence: [], wasEdited: false, repDistanceM: null,
    isInterval: false, intervalAnswered: false, repRows: [], splitRows: [], editedReps: null, alreadyEdited: false, keptSplits: null, read: { distanceM: null, timeMs: null, rate: 0, doesntAddUp: false },
  };
}

/** A piece from one photo. The split is always worked out from the metres and time, never taken from the monitor. */
export function photographedPiece(label: PieceLabel, photo: DraftPhoto, fields: MonitorFields, takenAt: number | null): Piece {
  const unsure = (field: ReadField) => field.value === null || field.confidence < 0.5;
  const interval = readsAsInterval(fields);
  const rows = (interval ? fields.repRows : fields.splitRows) ?? [];
  const distanceM = fields.distanceM.value ?? 0;
  const timeMs = fields.elapsedTimeMs.value ?? 0;
  const rate = fields.rate.value ?? 0;
  const readings = [fields.distanceM, fields.elapsedTimeMs, fields.splitMs, fields.rate];
  const low: PieceField[] = [];
  if (unsure(fields.distanceM)) low.push("distance");
  if (unsure(fields.elapsedTimeMs)) low.push("time");
  if (unsure(fields.rate)) low.push("rate");
  return {
    ...typedPiece(label), screens: [{ photos: [photo], rows, takenAt }], distanceM, timeMs, rate, splitMs: splitFor(distanceM, timeMs),
    ocrConfidence: readings.reduce((sum, field) => sum + field.confidence, 0) / readings.length, lowConfidence: low, repDistanceM: fields.repDistanceM,
    isInterval: interval, repRows: interval ? rows : [], splitRows: interval ? [] : rows,
    read: { distanceM: fields.distanceM.value, timeMs: fields.elapsedTimeMs.value, rate, doesntAddUp: fields.totalDoesntAddUp },
  };
}

export const isTyped = (piece: Piece) => piece.screens.length === 0;
export const photosOfPiece = (piece: Piece) => piece.screens.flatMap((screen) => screen.photos);

/** 10 for 10 × 500m, when the title's rep distance divides the total. Null for timed reps or an unread title. */
export function expectedReps({ repDistanceM, read }: Piece): number | null {
  if (!repDistanceM || read.distanceM === null || read.distanceM % repDistanceM !== 0) return null;
  const count = read.distanceM / repDistanceM;
  return count > 1 ? count : null;
}

/** The rows the reps come from: metres and time both read, the title's distance if it gave one, and never more than the total allows. */
function readRepRows(piece: Piece): MonitorRow[] {
  const read = piece.repRows.filter(({ distanceM, timeMs }) =>
    distanceM !== null && distanceM > 0 && timeMs !== null && timeMs > 0 && !(piece.repDistanceM && distanceM !== piece.repDistanceM));
  const expected = expectedReps(piece);
  if (expected === null || read.length <= expected) return read;
  const seen = new Set<string>();
  return read.filter(({ distanceM, timeMs }) => !seen.has(`${distanceM}/${timeMs}`) && seen.add(`${distanceM}/${timeMs}`)).slice(0, expected);
}
const readReps = (piece: Piece): Rep[] => readRepRows(piece).map(({ distanceM, timeMs, rate }) => ({ distanceM: distanceM!, timeMs: timeMs!, rate: rate ?? 0 }));
export const repsOf = (piece: Piece): Rep[] => piece.editedReps ?? readReps(piece);

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Whether every rep is here: they add up to the piece's metres, or its time within 0.1 s a rep. Only then is there a rep table. */
export function repsAreComplete(piece: Piece): boolean {
  const reps = repsOf(piece);
  const expected = expectedReps(piece);
  if (reps.length === 0 || (expected !== null && reps.length !== expected)) return false;
  return (piece.distanceM > 0 && sum(reps.map((r) => r.distanceM)) === piece.distanceM)
    || (piece.timeMs > 0 && Math.abs(sum(reps.map((r) => r.timeMs)) - piece.timeMs) <= 100 * reps.length);
}
export const postedReps = (piece: Piece): Rep[] => (piece.isInterval && repsAreComplete(piece) ? repsOf(piece) : []);

/** Corrects one rep. The totals follow, because an interval's total is its reps added up. */
export function withRep(piece: Piece, index: number, rep: Rep): Piece {
  const reps = repsOf(piece).map((old, i) => (i === index ? rep : old));
  const rates = reps.map((r) => r.rate).filter((rate) => rate > 0);
  const distanceM = sum(reps.map((r) => r.distanceM));
  const timeMs = sum(reps.map((r) => r.timeMs));
  return { ...piece, editedReps: reps, wasEdited: true, distanceM, timeMs, splitMs: splitFor(distanceM, timeMs), rate: rates.length > 0 ? Math.round((sum(rates) / rates.length) * 10) / 10 : piece.rate };
}

/** Puts the screens in workout order and joins their rows, each row once. */
function restitched(piece: Piece): Piece {
  const screens = screenOrder(piece.screens, piece.isInterval).map((index) => piece.screens[index]);
  const rows = stitch(screens.map((screen) => screen.rows));
  return { ...piece, screens, repRows: piece.isInterval ? rows : [], splitRows: piece.isInterval ? [] : rows, editedReps: null, keptSplits: null };
}

const inferredRepDistance = (piece: Piece) => equalRepDistance(piece.screens.flatMap((s) => s.rows), piece.read.distanceM ?? piece.distanceM);

/** Joins more screens of the same workout. If they read as intervals the piece becomes intervals, unless the rower said it's one piece. */
export function withScreens(piece: Piece, screens: DraftScreen[], other: { isInterval: boolean; repDistanceM: number | null }): Piece {
  const joined = { ...piece, screens: [...piece.screens, ...screens] };
  if (other.isInterval && !joined.intervalAnswered) joined.isInterval = true;
  if (joined.isInterval && joined.repDistanceM === null) joined.repDistanceM = other.repDistanceM ?? inferredRepDistance(joined);
  return restitched(joined);
}

/** The rower's answer: intervals (the rows are reps) or one continuous piece (the rows are its splits). */
export function answerInterval(piece: Piece, isInterval: boolean): Piece {
  const answered = { ...piece, intervalAnswered: true };
  if (isInterval === piece.isInterval) return answered;
  const changed = { ...answered, isInterval };
  if (isInterval && changed.repDistanceM === null) changed.repDistanceM = inferredRepDistance(changed);
  return restitched(changed);
}

function splitRowsAreComplete(rows: readonly MonitorRow[], distanceM: number, timeMs: number): boolean {
  if (rows.length < 2 || rows.some((row) => row.splitMs === null)) return false;
  const metres = rows.flatMap((row) => row.distanceM ?? []);
  const times = rows.flatMap((row) => row.timeMs ?? []);
  const lastTime = times[times.length - 1];
  if (metres.length === rows.length && distanceM > 0 && (sum(metres) === distanceM || metres[metres.length - 1] === distanceM)) return true;
  return times.length === rows.length && timeMs > 0 && (Math.abs(sum(times) - timeMs) <= 100 * rows.length || Math.abs(lastTime - timeMs) <= 100);
}
/** A continuous piece's splits: only when they cover it all, and its metres are still the ones read. */
export function postedSplits(piece: Piece): number[] | null {
  const { distanceM, timeMs } = piece.read;
  if (piece.keptSplits && distanceM === piece.distanceM) return piece.keptSplits;
  if (distanceM === null || distanceM !== piece.distanceM || distanceM <= 0 || !splitRowsAreComplete(piece.splitRows, distanceM, timeMs ?? 0)) return null;
  return piece.splitRows.map((row) => row.splitMs!);
}

/** Whether what will be posted differs from what the photos said: the post then says EDITED. */
export function numbersEdited(piece: Piece): boolean {
  if (isTyped(piece)) return piece.wasEdited;
  if (piece.alreadyEdited) return true;
  const { distanceM, timeMs, rate } = piece.read;
  if ((distanceM !== null && distanceM !== piece.distanceM) || (timeMs !== null && timeMs !== piece.timeMs) || Math.abs(rate - piece.rate) >= 0.05) return true;
  return piece.editedReps !== null && JSON.stringify(piece.editedReps) !== JSON.stringify(readReps(piece));
}

/** The total row doesn't add up, and its metres and time are still as read. */
export const totalInDoubt = (piece: Piece) => piece.read.doesntAddUp && piece.distanceM === piece.read.distanceM && piece.timeMs === piece.read.timeMs;
export function doubtfulReps(piece: Piece): number[] {
  const rows = readRepRows(piece);
  return repsOf(piece).flatMap((rep, i) => (rows[i]?.doesntAddUp && rep.timeMs === rows[i].timeMs && rep.distanceM === rows[i].distanceM ? [i] : []));
}

const listed = (numbers: readonly number[]) => (numbers.length > 1 ? `${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}` : String(numbers[0]));
export function repsCaption(piece: Piece): string | null {
  const numbers = doubtfulReps(piece).map((i) => i + 1);
  if (numbers.length === 0) return null;
  return numbers.length === 1
    ? `Rep ${numbers[0]} doesn’t add up. Check its time and metres against your photo.`
    : `Reps ${listed(numbers)} don’t add up. Check their times and metres against your photos.`;
}
export function splitsCaption(piece: Piece): string | null {
  const numbers = piece.splitRows.flatMap((row, i) => (row.doesntAddUp ? [i + 1] : []));
  if (numbers.length === 0) return null;
  return numbers.length === 1
    ? `Split ${numbers[0]} on the monitor doesn’t add up, so it may be misread.`
    : `Splits ${listed(numbers)} on the monitor don’t add up, so they may be misread.`;
}

/** Any two of distance, time and split give the third. `keepSplit` is set when the split was typed more recently than the time. */
export function withDistance(piece: Piece, distanceM: number, keepSplit: boolean): Piece {
  if (distanceM === piece.distanceM) return piece;
  const next = { ...piece, distanceM, wasEdited: true };
  if (piece.splitMs > 0 && (keepSplit || piece.timeMs === 0)) return { ...next, timeMs: timeFor(piece.splitMs, distanceM) };
  return { ...next, splitMs: splitFor(distanceM, piece.timeMs) };
}
export function withTime(piece: Piece, timeMs: number): Piece {
  if (timeMs === piece.timeMs) return piece;
  const next = { ...piece, timeMs, wasEdited: true };
  if (piece.distanceM > 0) return { ...next, splitMs: splitFor(piece.distanceM, timeMs) };
  return piece.splitMs > 0 ? { ...next, distanceM: distanceFor(timeMs, piece.splitMs) } : next;
}
export function withSplit(piece: Piece, splitMs: number): Piece {
  if (splitMs === piece.splitMs) return piece;
  const next = { ...piece, splitMs, wasEdited: true };
  if (piece.distanceM > 0) return { ...next, timeMs: timeFor(splitMs, piece.distanceM) };
  return piece.timeMs > 0 ? { ...next, distanceM: distanceFor(piece.timeMs, splitMs) } : next;
}
export const withRate = (piece: Piece, rate: number): Piece => (rate === piece.rate ? piece : { ...piece, rate, wasEdited: true });
