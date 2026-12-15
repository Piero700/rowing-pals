// Port of Core/Services/NotebookRules.swift (CoachNotebook, CoachNotebookRower; decision 96, NP4): one page per past workout
// that has a notepad or any scores, each rower's pieces on it (their own post, which wins, or what a coach typed), and one
// rower's line across the pages. Pure, so it can be tested.
import { roundHalfAway } from "./coachingRules";
import type { CoachWorkout, WorkoutPiece } from "./calendarTypes";
import {
  cell, fadeText, metresAt, ordered, reps as repsOf, rowStatus, spotKey, testOf, timeAt, type Cell, type CoachNotepad, type NotepadScore,
  type RowStatus, type StandardTest,
} from "./notepadRules";
import { rowedReps, type RowedRep, type WorkoutLinkedSession } from "./workoutRules";

/** One workout, with everything the Notebook reads about it. */
export interface NotebookSource {
  workout: CoachWorkout;
  /** The pieces the page goes by (`piecesOfWorkout`). */
  pieces: WorkoutPiece[];
  audience: ReadonlySet<string>;
  sessions: readonly WorkoutLinkedSession[];
  notepad: CoachNotepad | null;
  scores: readonly NotepadScore[];
}

/** A rower as the Notebook names them. */
export interface NotebookRower {
  id: string;
  name: string;
}

/** Where a rower's line on a page came from: nothing yet, their own post, a coach's score, or sat out every piece. */
export type Origin = "none" | "posted" | "noted" | "satOut";

/** The mean of the known values, to the tenth; null with none. */
export function mean(values: readonly (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  if (known.length === 0) return null;
  return roundHalfAway(known.reduce((a, b) => a + b, 0) / known.length / 100) * 100;
}

export interface NotebookRow {
  rowerId: string;
  name: string;
  /** One per rep: what its box shows. */
  cells: Cell[];
  /** They have a post for it. */
  hasPost: boolean;
  /** One per rep: the split, or null (not rowed, or sat out). */
  splits: (number | null)[];
  satOut: boolean[];
  /** One per rep: the rower's target split, when there is one. */
  targets: (number | null)[];
  /** A test's result: its time (or metres for a timed test). */
  timeMs: number | null;
  metres: number | null;
  origin: Origin;
}

export const rowAverage = (row: NotebookRow): number | null => mean(row.splits);
/** The average of the targets for the pieces rowed. */
export const rowAverageTarget = (row: NotebookRow): number | null =>
  mean(row.splits.map((split, i) => (split === null ? null : row.targets[i] ?? null)));
/** The average against its target (positive: slower). */
export function rowAverageDelta(row: NotebookRow): number | null {
  const average = rowAverage(row), target = rowAverageTarget(row);
  return average === null || target === null ? null : average - target;
}
export const isAllSatOut = (row: NotebookRow): boolean => row.satOut.length > 0 && row.satOut.every(Boolean);
export const hasSplits = (row: NotebookRow): boolean => row.splits.some((s) => s !== null);

export interface NotebookPage {
  workout: CoachWorkout;
  reps: (WorkoutPiece | null)[];
  test: StandardTest | null;
  rows: NotebookRow[];
  notes: string;
}

export const isTestPage = (page: NotebookPage): boolean => page.test !== null && page.reps.length === 1;

/** "6 posted · 4 typed · 1 sat out" (only the parts that aren't nought). Anyone a coach typed a piece for counts as typed. */
export function sourcesText(page: NotebookPage): string {
  const count = (origin: Origin) => page.rows.filter((r) => r.origin === origin).length;
  const parts: string[] = [];
  if (count("posted") > 0) parts.push(`${count("posted")} posted`);
  if (count("noted") > 0) parts.push(`${count("noted")} typed`);
  if (count("satOut") > 0) parts.push(`${count("satOut")} sat out`);
  return parts.length === 0 ? "Nothing in yet" : parts.join(" · ");
}

/** How far a rower is with the session. */
export const statusOf = (page: NotebookPage, row: NotebookRow, isOver: boolean): RowStatus =>
  rowStatus(row.cells, page.reps[0] !== null, row.hasPost, isOver);

/** The squad's average on each piece. */
export const squadSplits = (page: NotebookPage): (number | null)[] =>
  page.reps.map((_, rep) => mean(page.rows.map((r) => r.splits[rep] ?? null)));
export const squadAverage = (page: NotebookPage): number | null => mean(page.rows.map(rowAverage));
/** The squad's average against target on each piece (positive: slower). */
export const squadDeltas = (page: NotebookPage): (number | null)[] =>
  page.reps.map((_, rep) => mean(page.rows.map((r) => {
    const split = r.splits[rep] ?? null, target = r.targets[rep] ?? null;
    return split === null || target === null ? null : split - target;
  })));
export const squadAverageDelta = (page: NotebookPage): number | null => mean(page.rows.map(rowAverageDelta));
export const squadTime = (page: NotebookPage): number | null => mean(page.rows.map((r) => r.timeMs));
/** A timed test's average, to the metre. */
export function squadMetres(page: NotebookPage): number | null {
  const known = page.rows.map((r) => r.metres).filter((m): m is number => m !== null);
  return known.length === 0 ? null : roundHalfAway(known.reduce((a, b) => a + b, 0) / known.length);
}

/** Whether a past workout gets a page: it has a notepad, a coach's score, or a rower's post. */
export const hasPage = (source: NotebookSource): boolean =>
  source.notepad !== null || source.scores.length > 0 || source.sessions.length > 0;

/** One rower's line: each box is their own post where it covers the piece, else what a coach typed. `posted` is null without a
 *  post. The session page, the list of sessions and a rower's page all build it here. */
export function rowOf(o: {
  rower: NotebookRower; reps: readonly (WorkoutPiece | null)[]; test: StandardTest | null;
  noted: (rep: number) => NotepadScore | null | undefined; posted: readonly (RowedRep | null)[] | null;
  target?: (piece: WorkoutPiece) => number | null;
}): NotebookRow {
  const { rower, reps, test, noted, posted, target = () => null } = o;
  const cells = reps.map((_, rep) => cell(noted(rep), posted?.[rep]?.splitMs ?? null));
  const splits = cells.map((c) => (c.kind === "posted" || c.kind === "noted" ? c.splitMs : null));
  const satOut = cells.map((c) => c.kind === "satOut");
  const has = (kind: Cell["kind"]) => cells.some((c) => c.kind === kind);
  // The time or metres a coach typed go with their split, never beside a posted one.
  const typed = cells[0]?.kind === "noted" ? noted(0) : null;
  const piece = reps[0] ?? null;
  const first = splits[0] ?? null;
  return {
    rowerId: rower.id, name: rower.name, cells, hasPost: posted !== null, splits, satOut,
    targets: reps.map((p) => (p === null ? null : target(p))),
    timeMs: test === null ? null : typed?.timeMs ?? (first === null ? null : timeAt(first, piece)),
    metres: test === null ? null : typed?.distanceM ?? (first === null ? null : metresAt(first, piece)),
    origin: has("noted") ? "noted" : has("posted") ? "posted" : satOut.length > 0 && satOut.every(Boolean) ? "satOut" : "none",
  };
}

/** One workout's page: its rowers in erg order (only those in `squad`, when given), each with their pieces. */
export function page(
  source: NotebookSource, rowers: readonly NotebookRower[], squad: ReadonlySet<string> | null = null,
  target: (rowerId: string, piece: WorkoutPiece) => number | null = () => null,
): NotebookPage {
  const reps = repsOf(source.pieces);
  const test = testOf(source.workout);
  const inPage = rowers.filter((r) => source.audience.has(r.id) && (squad === null || squad.has(r.id)));
  const byId = new Map(inPage.map((r) => [r.id, r]));
  const noted = new Map(source.scores.map((s) => [spotKey({ rowerId: s.userId, rep: s.pieceIndex }), s]));
  const rows = ordered(inPage, source.notepad?.rowerOrder ?? []).map((id) => {
    const mine = source.sessions.filter((s) => s.userId === id);
    return rowOf({
      rower: byId.get(id)!, reps, test, noted: (rep) => noted.get(spotKey({ rowerId: id, rep })),
      posted: mine.length === 0 ? null : rowedReps(source.pieces, mine.flatMap((s) => s.segments)),
      target: (piece) => target(id, piece),
    });
  });
  return { workout: source.workout, reps, test, rows, notes: source.notepad?.notes ?? "" };
}

/** "+1.5", "−0.2", "±0.0": a split against its target, in seconds (positive: slower). */
export const deltaText = (ms: number): string => fadeText(ms);

// MARK: - One rower's line (CoachNotebookRower)

export interface NotebookLine {
  page: NotebookPage;
  row: NotebookRow;
  isToday: boolean;
}

export interface RowerSummary {
  /** Pages they rowed on, of the pages they were in. */
  done: number;
  of: number;
  /** Their average against target across the pages that had one (positive: slower). */
  averageDelta: number | null;
  fastestMs: number | null;
}

const when = (w: CoachWorkout) => `${w.workoutDate} ${w.startTime ?? ""}`;

/** The rower's line on every page they're in, newest first. */
export function lines(rowerId: string, pages: readonly NotebookPage[], today: ReadonlySet<string> = new Set()): NotebookLine[] {
  return pages
    .flatMap((p) => {
      const row = p.rows.find((r) => r.rowerId === rowerId);
      return row ? [{ page: p, row, isToday: today.has(p.workout.id) }] : [];
    })
    .sort((x, y) => (when(x.page.workout) < when(y.page.workout) ? 1 : when(x.page.workout) > when(y.page.workout) ? -1 : 0));
}

/** Sessions done, average against target and fastest piece, over the past pages (today's, still being written, isn't counted). */
export function summary(all: readonly NotebookLine[]): RowerSummary {
  const past = all.filter((l) => !l.isToday);
  const rowed = past.filter((l) => hasSplits(l.row));
  const fastest = past.filter((l) => !isTestPage(l.page)).flatMap((l) => l.row.splits.filter((s): s is number => s !== null));
  return {
    done: rowed.length,
    of: past.length,
    averageDelta: mean(past.map((l) => (isTestPage(l.page) ? null : rowAverageDelta(l.row)))),
    fastestMs: fastest.length === 0 ? null : Math.min(...fastest),
  };
}
