// Port of Core/Services/NotepadRules.swift (decision 96), without the scanning join (NP2's join, stitch, scannedScores and
// overlapLength: scanning the monitor stays in the iPhone app). Also the stored shapes of Core/Models/NotepadBlock,
// NotepadScore and CoachNotepad. The arithmetic behind the coach notepad, free of the network: the reps a page has
// columns for, what each box shows, the order Next walks in, the rowers' erg order, turning a typed time or metres into a
// split, and the limits on blocks.
import { metresText } from "../../lib/format";
import { addDays, dayText } from "./calendarRules";
import { roundHalfAway } from "./coachingRules";
import type { CoachWorkout, WorkoutPiece } from "./calendarTypes";

/** The same limits `save_notepad` holds the server to. */
export const maxBlocks = 30;
export const maxTableColumns = 5;
/** Rows under a table's headings. */
export const maxTableRows = 50;
export const maxTextLength = 4000;
export const maxTableCellLength = 200;
export const maxTitleLength = 80;
export const maxNotesLength = 10000;
/** A split the notepad will save, as the server checks it. */
export const splitRange = { min: 30_000, max: 600_000 } as const;
export const rateRange = { min: 10, max: 70 } as const;

// MARK: - Stored shapes

/** One block a coach added to a page: a text box, or a table with a title, a heading row and rows under it. */
export interface NotepadBlock {
  id: string;
  kind: "text" | "table";
  /** A text box's words. */
  text: string;
  /** A table's name. */
  title: string;
  /** A table's boxes, row by row; the first row is its headings. */
  cells: string[][];
}

/** A score a coach put on the notepad for one rower's rep: a split, with the time or metres typed and the rate, or sat out. */
export interface NotepadScore {
  workoutId: string;
  userId: string;
  /** The rep, counting every rep of every piece from 0. */
  pieceIndex: number;
  /** Null only when sat out. */
  splitMs: number | null;
  timeMs: number | null;
  distanceM: number | null;
  rate: number | null;
  satOut: boolean;
  /** "scanned": read off the monitor on the iPhone. */
  source: "typed" | "scanned";
  /** A test's 500m splits, when they were scanned off the monitor (NP3). */
  splits500Ms: number[] | null;
  /** The coach who last put it in; missing where it isn't read. */
  updatedBy?: string | null;
}

/** A set workout's page: the blocks, its Notes and the order the coach put the rowers in. */
export interface CoachNotepad {
  workoutId: string;
  clubId: string;
  blocks: NotepadBlock[];
  notes: string;
  /** Rowers in erg order; anyone not listed follows, by name. */
  rowerOrder: string[];
  /** The coach who last changed the page; missing where it isn't read. */
  updatedBy?: string | null;
}

export const newId = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `b-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

/** A block as stored: a text box keeps its text, a table its title and cells (NotepadBlock.encode). */
export function encodeBlock(block: NotepadBlock): Record<string, unknown> {
  return block.kind === "text"
    ? { id: block.id, kind: "text", text: block.text }
    : { id: block.id, kind: "table", title: block.title, cells: block.cells };
}

/** A stored block, or null when it isn't one (NotepadBlock's decoder: a missing id gets a new one). */
export function decodeBlock(value: unknown): NotepadBlock | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (v.kind !== "text" && v.kind !== "table") return null;
  const cells = Array.isArray(v.cells)
    ? v.cells.map((row) => (Array.isArray(row) ? row.map((c) => (typeof c === "string" ? c : "")) : []))
    : [];
  return {
    id: typeof v.id === "string" ? v.id : newId(),
    kind: v.kind,
    text: typeof v.text === "string" ? v.text : "",
    title: typeof v.title === "string" ? v.title : "",
    cells,
  };
}

// MARK: - Columns

/** One piece per rep the workout asks for, in order; a workout without pieces still has one column, with no piece. */
export function reps(pieces: readonly WorkoutPiece[]): (WorkoutPiece | null)[] {
  const all = pieces.flatMap((piece) => Array.from({ length: Math.max(1, piece.reps) }, () => piece));
  return all.length === 0 ? [null] : all;
}

/** A standard test's target (StandardTest.all): what a test set without pieces is. */
export interface StandardTest {
  key: string;
  label: string;
  target: { kind: "distance"; m: number } | { kind: "duration"; ms: number };
}

export const STANDARD_TESTS: readonly StandardTest[] = [
  { key: "500m", label: "500m", target: { kind: "distance", m: 500 } },
  { key: "1k", label: "1k", target: { kind: "distance", m: 1000 } },
  { key: "2k", label: "2k", target: { kind: "distance", m: 2000 } },
  { key: "5k", label: "5k", target: { kind: "distance", m: 5000 } },
  { key: "6k", label: "6k", target: { kind: "distance", m: 6000 } },
  { key: "10k", label: "10k", target: { kind: "distance", m: 10000 } },
  { key: "4min", label: "4min", target: { kind: "duration", ms: 4 * 60 * 1000 } },
  { key: "30min", label: "30min", target: { kind: "duration", ms: 30 * 60 * 1000 } },
  { key: "60min", label: "60min", target: { kind: "duration", ms: 60 * 60 * 1000 } },
];

const plainPiece = (kind: WorkoutPiece["kind"], value: number): WorkoutPiece =>
  ({ kind, value, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null });

/** The pieces the notepad goes by: the ones added with Pieces (the pieces decide the reps, never the title). A test set
 *  without pieces is still its one piece: a 2k test is 2,000 m, a 30min is 30:00. Anything else without pieces is none. */
export function piecesOf(set: readonly WorkoutPiece[], _title: string, testKey: string | null | undefined): WorkoutPiece[] {
  if (set.length > 0) return [...set];
  const test = STANDARD_TESTS.find((t) => t.key === testKey);
  if (!test) return [];
  return test.target.kind === "distance" ? [plainPiece("distance", test.target.m)] : [plainPiece("time", test.target.ms)];
}

/** The same, from a whole workout (NotepadRules.pieces(of:)). */
export const piecesOfWorkout = (workout: Pick<CoachWorkout, "pieces" | "title" | "testKey">): WorkoutPiece[] =>
  piecesOf(workout.pieces ?? [], workout.title, workout.testKey);

/** The standard test a workout was set as (its `test_key`), if any. */
export const testOf = (workout: Pick<CoachWorkout, "testKey">): StandardTest | null =>
  STANDARD_TESTS.find((t) => t.key === workout.testKey) ?? null;

// MARK: - The rower's Feed card (NP4)

/** The scores a rower's coaches noted for them on one workout (CoachNotedScores). */
export interface CoachNotedScores {
  workoutId: string;
  title: string;
  workoutDate: string;
  pieces: WorkoutPiece[];
  testKey: string | null;
  coachName: string | null;
  clubName: string | null;
  erg: number | null;
  scores: { index: number; splitMs: number | null; satOut: boolean }[];
  postedAverageMs: number | null;
}

/** The card shows from the workout's day to this many days after it. */
export const rowerCardDays = 3;

/** The first day whose workouts still show a card: `rowerCardDays` before today. */
export const rowerCardSince = (today: Date): string => dayText(addDays(today, -rowerCardDays));

/** Workouts up to today on which the coach noted at least one split for the rower. */
export function rowerCards(all: readonly CoachNotedScores[], today: string, since: string): CoachNotedScores[] {
  return all.filter((card) => card.workoutDate <= today && card.workoutDate >= since && card.scores.some((s) => s.splitMs !== null));
}

// MARK: - Many pieces (NP3)

/** More reps than this and the table adds each rower's best piece and fade. */
export const summaryRepThreshold = 4;
/** Slower by this much at the end and the fade shows in red. */
export const fadeWarningMs = 1500;

export interface RowSummary {
  done: number;
  total: number;
  averageMs: number | null;
  bestMs: number | null;
  /** The last pieces' average against the first pieces' (positive: slower at the end). */
  fadeMs: number | null;
}

const roundedToTenth = (ms: number): number => roundHalfAway(ms / 100) * 100;

/** How many pieces each end of the fade compares: five, or half the workout when it has fewer than ten. */
export const fadeWindow = (repCount: number): number => Math.min(5, Math.floor(repCount / 2));

/** A rower's splits, one per rep (null: none, or sat out), as the Summary shows them. */
export function summary(splits: readonly (number | null)[]): RowSummary {
  const values = splits.filter((s): s is number => s !== null);
  const window = fadeWindow(splits.length);
  const mean = (items: readonly (number | null)[]): number | null => {
    const known = items.filter((s): s is number => s !== null);
    return known.length === 0 ? null : known.reduce((a, b) => a + b, 0) / known.length;
  };
  let fade: number | null = null;
  if (window > 0) {
    const first = mean(splits.slice(0, window));
    const last = mean(splits.slice(splits.length - window));
    if (first !== null && last !== null) fade = roundedToTenth(last - first);
  }
  return {
    done: values.length,
    total: splits.length,
    averageMs: values.length === 0 ? null : roundedToTenth(values.reduce((a, b) => a + b, 0) / values.length),
    bestMs: values.length === 0 ? null : Math.min(...values),
    fadeMs: fade,
  };
}

/** "+2.1", "−0.4", "±0.0" (seconds). */
export function fadeText(ms: number): string {
  const sign = ms > 0 ? "+" : ms < 0 ? "−" : "±";
  const tenths = Math.trunc(Math.abs(ms) / 100);
  return `${sign}${Math.trunc(tenths / 10)}.${tenths % 10}`;
}

// MARK: - Timed pieces and tests (NP3)

/** The metres rowed in a timed piece at this split (time ÷ split × 500); null for anything else. */
export function metresAt(splitMs: number, piece: WorkoutPiece | null): number | null {
  if (!piece || piece.kind !== "time" || !(splitMs > 0)) return null;
  return roundHalfAway((piece.value / splitMs) * 500);
}

/** The time a distance piece took at this split; null for anything else. */
export function timeAt(splitMs: number, piece: WorkoutPiece | null): number | null {
  if (!piece || piece.kind !== "distance") return null;
  return roundedToTenth((splitMs * piece.value) / 500);
}

/** Where each split row ends: "500 m", "1,000 m", … for a 2k's four rows; plain numbers when the distance isn't known. */
export function splitLabels(count: number, piece: WorkoutPiece | null): string[] {
  if (count <= 0) return [];
  const indices = Array.from({ length: count }, (_, i) => i + 1);
  if (!piece || piece.kind !== "distance" || !(piece.value > 0)) return indices.map(String);
  return indices.map((i) => metresText((piece.value * i) / count));
}

/** "1,000" from 1000: thousands grouped as the UK writes them. */
export function grouped(value: number): string {
  const digits = String(Math.abs(value));
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= 3) groups.unshift(digits.slice(Math.max(0, end - 3), end));
  return (value < 0 ? "-" : "") + groups.join(",");
}

// MARK: - Boxes

/** One box, as the page shows it. */
export type Cell =
  | { kind: "empty" }
  /** From the rower's own linked post. */
  | { kind: "posted"; splitMs: number }
  /** What a coach typed (or scanned on the iPhone). */
  | { kind: "noted"; splitMs: number }
  | { kind: "satOut" };

/** What a box shows on the web: the rower's own post wins over anything a coach typed (decision 130). The iPhone's notepad
 *  still shows the coach's. */
export function cell(noted: NotepadScore | null | undefined, postedSplitMs: number | null | undefined): Cell {
  if (postedSplitMs !== null && postedSplitMs !== undefined) return { kind: "posted", splitMs: postedSplitMs };
  if (noted?.satOut) return { kind: "satOut" };
  if (noted && noted.splitMs !== null) return { kind: "noted", splitMs: noted.splitMs };
  return { kind: "empty" };
}

/** How far a rower is with a session, from their posts and what a coach typed together. */
export type RowStatus =
  | { kind: "done" }
  | { kind: "partly"; completed: number; total: number }
  | { kind: "satOut" }
  | { kind: "notYet" }
  | { kind: "absent" };

/** A rower's status from their boxes. `hasPost`: they have a post for it, which is the whole session when it has no pieces.
 *  `isOver`: its day has gone, so nothing in is absent. */
export function rowStatus(cells: readonly Cell[], hasPieces: boolean, hasPost: boolean, isOver: boolean): RowStatus {
  const total = cells.length;
  const completed = cells.filter((c) => c.kind === "posted" || c.kind === "noted").length;
  const out = cells.filter((c) => c.kind === "satOut").length;
  if (!hasPieces && hasPost) return { kind: "done" };
  if (total > 0 && out === total) return { kind: "satOut" };
  if (completed > 0 && completed + out === total) return { kind: "done" };
  if (completed > 0 || out > 0 || hasPost) return { kind: "partly", completed, total };
  return { kind: isOver ? "absent" : "notYet" };
}

/** One rower's rep, as Next walks the page. */
export interface Spot {
  rowerId: string;
  rep: number;
}

export const spotKey = (spot: Spot): string => `${spot.rowerId}#${spot.rep}`;

/** Where Next goes after `spot`: down to the next rower on the same rep, skipping anyone sat out on it or whose own post has it;
 *  after the last, the first empty box of the next rep that has one. Null when the page is full. */
export function next(spot: Spot, order: readonly string[], repCount: number, cellAt: (spot: Spot) => Cell): Spot | null {
  const position = order.indexOf(spot.rowerId);
  if (position >= 0) {
    for (const rower of order.slice(position + 1)) {
      const candidate = { rowerId: rower, rep: spot.rep };
      const { kind } = cellAt(candidate);
      if (kind !== "satOut" && kind !== "posted") return candidate;
    }
  }
  if (spot.rep + 1 >= repCount) return null;
  for (let rep = spot.rep + 1; rep < repCount; rep++) {
    for (const rower of order) {
      const candidate = { rowerId: rower, rep };
      if (cellAt(candidate).kind === "empty") return candidate;
    }
  }
  return null;
}

// MARK: - Rowers

/** The rowers in erg order: those the coach placed, in that order, then everyone else by name. Anyone placed who isn't in
 *  the workout any more drops out. */
export function ordered(rowers: readonly { id: string; name: string }[], savedOrder: readonly string[]): string[] {
  const present = new Set(rowers.map((r) => r.id));
  const seen = new Set<string>();
  const placed = savedOrder.filter((id) => {
    if (!present.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const rest = rowers
    .filter((r) => !seen.has(r.id))
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" }))
    .map((r) => r.id);
  return [...placed, ...rest];
}

/** `items` with the ones at `source` moved to `destination`, as a list's drag-to-reorder reports it (`destination` counts
 *  positions before the move). */
export function moved<T>(items: readonly T[], source: readonly number[], destination: number): T[] {
  const valid = [...new Set(source)].filter((i) => i >= 0 && i < items.length).sort((a, b) => a - b);
  if (valid.length === 0) return [...items];
  const moving = valid.map((i) => items[i]);
  const result = items.filter((_, i) => !valid.includes(i));
  const insertAt = Math.min(result.length, Math.max(0, destination - valid.filter((i) => i < destination).length));
  result.splice(insertAt, 0, ...moving);
  return result;
}

/** "Ollie H." from "Ollie Hart"; a single name stays as it is. */
export function shortName(name: string): string {
  const parts = name.split(" ").filter((p) => p !== "");
  if (parts.length <= 1) return name;
  const initial = [...parts[parts.length - 1]][0];
  return `${parts[0]} ${initial}.`;
}

// MARK: - Typing a score

/** What the coach types off the monitor: the average split, the piece's time (a distance piece) or the metres (a time piece). */
export type EntryMode = "split" | "time" | "metres";

/** A distance piece takes the split or the time, a time piece the split or the metres, a workout without pieces the split. */
export function modes(piece: WorkoutPiece | null): EntryMode[] {
  if (piece?.kind === "distance") return ["split", "time"];
  if (piece?.kind === "time") return ["split", "metres"];
  return ["split"];
}

/** What was typed, ready to save: the split, plus the time or metres it came from. */
export interface Entry {
  splitMs: number;
  timeMs: number | null;
  distanceM: number | null;
}

/** A typed value as a score for `piece`, or null when it can't be one. A split and a time come in as milliseconds, metres as
 *  metres. The split is kept to the tenth and must be one a rower could hold (`splitRange`). */
export function entry(value: number, mode: EntryMode, piece: WorkoutPiece | null): Entry | null {
  if (!(value > 0)) return null;
  let result: Entry;
  if (mode === "split") {
    result = { splitMs: roundedToTenth(value), timeMs: null, distanceM: null };
  } else if (mode === "time") {
    if (!piece || piece.kind !== "distance" || !(piece.value > 0)) return null;
    result = { splitMs: roundedToTenth((value * 500) / piece.value), timeMs: value, distanceM: null };
  } else {
    if (!piece || piece.kind !== "time" || !(piece.value > 0)) return null;
    result = { splitMs: roundedToTenth((piece.value * 500) / value), timeMs: null, distanceM: value };
  }
  return result.splitMs >= splitRange.min && result.splitMs <= splitRange.max ? result : null;
}

/** A typed rate, or null when it's blank or no rate a rower rows at. */
export function rate(text: string): number | null {
  const digits = text.replace(/\D/g, "");
  if (digits === "") return null;
  const value = parseInt(digits, 10);
  return value >= rateRange.min && value <= rateRange.max ? value : null;
}

/** Whole metres from what was typed. */
export function metres(text: string): number | null {
  const digits = text.replace(/\D/g, "").slice(0, 6);
  if (digits === "") return null;
  const value = parseInt(digits, 10);
  return value > 0 ? value : null;
}

// MARK: - Blocks

export const newText = (): NotepadBlock => ({ id: newId(), kind: "text", text: "", title: "", cells: [] });

/** A new table: three headings ready to rename, and two empty rows. */
export const newTable = (): NotepadBlock => ({
  id: newId(), kind: "table", text: "", title: "Table", cells: [["Rower", "Technique", "Next time"], ["", "", ""], ["", "", ""]],
});

export const canAddBlock = (blocks: readonly NotepadBlock[]): boolean => blocks.length < maxBlocks;

/** The table with one more empty row, unless it's full. */
export function addingRow(block: NotepadBlock): NotepadBlock {
  if (block.kind !== "table" || block.cells.length - 1 >= maxTableRows) return block;
  return { ...block, cells: [...block.cells, Array.from({ length: Math.max(1, block.cells[0]?.length ?? 1) }, () => "")] };
}

/** The table with one more column, headed "Column n", unless it has `maxTableColumns`. */
export function addingColumn(block: NotepadBlock): NotepadBlock {
  const columns = block.cells[0]?.length ?? 0;
  if (block.kind !== "table" || columns >= maxTableColumns) return block;
  const cells = block.cells.length === 0 ? [[]] : block.cells;
  return { ...block, cells: cells.map((row, i) => [...row, i === 0 ? `Column ${columns + 1}` : ""]) };
}

/** A box's text, cut to what the server keeps. */
export function clipped(text: string, limit: number): string {
  const chars = [...text];
  return chars.length > limit ? chars.slice(0, limit).join("") : text;
}
