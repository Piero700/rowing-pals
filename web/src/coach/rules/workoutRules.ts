// The parts of Core/Services/WorkoutRules.swift ported so far: how a land session's pieces read as text (the share
// picture) and which linked pieces count as which rep (Compare's Pieces). The workouts task completes the port.
import { dayLabel, parseDay } from "./calendarRules";
import type { CoachWorkout, WorkoutPiece } from "./calendarTypes";

const pad = (n: number) => String(n).padStart(2, "0");

/** "2,000m", or a time in minutes as rowers say it: "20:00", "60:00". */
export function valueText(piece: WorkoutPiece): string {
  if (piece.kind === "distance") return `${piece.value.toLocaleString("en-GB")}m`;
  const seconds = Math.floor(piece.value / 1000);
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}

/** The editor's row title: "2,000m × 3". */
export const pieceTitle = (piece: WorkoutPiece): string => `${valueText(piece)} × ${Math.max(1, piece.reps)}`;

/** "26–28", "26" or null. */
export function pieceRateText(piece: Pick<WorkoutPiece, "rateMin" | "rateMax">): string | null {
  const { rateMin: min, rateMax: max } = piece;
  if (min !== null && max !== null && min !== max) return `${min}–${max}`;
  if (min !== null) return String(min);
  if (max !== null) return String(max);
  return null;
}

/** The workout's rate band, from its first piece with one. */
export function rateText(pieces: WorkoutPiece[]): string | null;
export function rateText(piece: WorkoutPiece): string | null;
export function rateText(from: WorkoutPiece | WorkoutPiece[]): string | null {
  if (!Array.isArray(from)) return pieceRateText(from);
  for (const piece of from) {
    const text = pieceRateText(piece);
    if (text !== null) return text;
  }
  return null;
}

/** The workout's rest, from its first piece with one: "5:00". */
export function restText(pieces: WorkoutPiece[]): string | null {
  const rest = pieces.find((p) => p.restMs !== null && p.restMs > 0)?.restMs;
  return rest == null ? null : clock(rest);
}

/** The pieces in one line, as the rower's card shows them: "3 × 2,000m", "1 × 60:00". */
export function piecesSummary(pieces: WorkoutPiece[]): string | null {
  if (pieces.length === 0) return null;
  return pieces.map((p) => `${Math.max(1, p.reps)} × ${valueText(p)}`).join(" + ");
}

/** "1:42", or "2:05.4" with a tenth. */
export function splitText(ms: number): string {
  const tenths = Math.round(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  const tenth = tenths % 10;
  return tenth === 0 ? `${minutes}:${pad(seconds)}` : `${minutes}:${pad(seconds)}.${tenth}`;
}

/** "5:00", "1:00:00". */
export function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60), seconds = total % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

/** "Wed 25 Nov · 06:30", or "Sat 28 Nov" with no set time. */
export function whenText(workout: Pick<CoachWorkout, "workoutDate" | "startTime">): string {
  const day = parseDay(workout.workoutDate);
  if (!day) return workout.workoutDate;
  return workout.startTime ? `${dayLabel(day)} · ${workout.startTime.slice(0, 5)}` : dayLabel(day);
}

// MARK: - Done, partly, not yet (WorkoutRules.rowedReps / status; Compare's Pieces reads the reps)

/** One piece of a linked session, as read back from `segments` (WorkoutRules.LinkedSegment). */
export interface LinkedSegment {
  /** "YYYY-MM-DD". */
  sessionDate: string;
  position: number;
  label: string;
  distanceM: number;
  timeMs: number;
  splitMs: number;
  rate: number | null;
  /** An interval photo's rep distance (decision 31): one segment holding several reps. */
  repDistanceM: number | null;
}

/** One rep as rowed. */
export interface RowedRep {
  splitMs: number;
  rate: number | null;
}

export type WorkoutStatus =
  | { kind: "done" }
  | { kind: "partly"; completed: number; total: number }
  | { kind: "notYet" }
  | { kind: "absent" };

/** Every rep the workout asks for, in order. */
export const totalReps = (pieces: readonly WorkoutPiece[]): number => pieces.reduce((n, p) => n + Math.max(1, p.reps), 0);

/** A segment as the reps it holds: an interval photo with a rep distance becomes that many. */
function expand(segment: LinkedSegment): LinkedSegment[] {
  const rep = segment.repDistanceM;
  if (rep === null || !(rep > 0) || segment.distanceM < rep * 2) return [segment];
  const count = Math.floor(segment.distanceM / rep);
  const one: LinkedSegment = { ...segment, distanceM: rep, timeMs: Math.trunc(segment.timeMs / count), repDistanceM: null };
  return Array.from({ length: count }, () => one);
}

/** Whether a rowed piece completes one rep: the distance or time, within the monitor's own rounding (the same allowance
 *  as a test: 1%, at least 5 m or 2 s). */
export function covers(segment: Pick<LinkedSegment, "distanceM" | "timeMs">, piece: Pick<WorkoutPiece, "kind" | "value">): boolean {
  if (piece.kind === "distance") return segment.distanceM >= piece.value - Math.max(5, Math.trunc(piece.value / 100));
  return segment.timeMs >= piece.value - Math.max(2000, Math.trunc(piece.value / 100));
}

/** The rower's reps, one slot per rep the workout asks for (null: not rowed). Warm-ups and cool-downs never count.
 *  Linked pieces are taken in the order they were rowed; each fills the next rep it's long enough for, and anything else
 *  (a stray short piece) is skipped. An interval photo with a rep distance counts as that many reps at its average split. */
export function rowedReps(pieces: readonly WorkoutPiece[], segments: readonly LinkedSegment[]): (RowedRep | null)[] {
  const wanted = pieces.flatMap((p) => Array.from({ length: Math.max(1, p.reps) }, () => p));
  const rowed = segments
    .filter((s) => s.label !== "warmup" && s.label !== "cooldown")
    .slice()
    .sort((a, b) => (a.sessionDate === b.sessionDate ? a.position - b.position : a.sessionDate < b.sessionDate ? -1 : 1))
    .flatMap(expand);
  const result: (RowedRep | null)[] = wanted.map(() => null);
  let next = 0;
  for (const rep of rowed) {
    if (next >= wanted.length) break;
    if (covers(rep, wanted[next])) {
      result[next] = { splitMs: rep.splitMs, rate: rep.rate };
      next += 1;
    }
  }
  return result;
}

/** Done, partly, not yet or absent (decisions 49, 57): partly is a linked session that didn't complete the whole workout;
 *  with nothing linked it's not yet on the day and absent once the day `isOver`. Without pieces, any linked session is
 *  the workout. */
export function status(
  pieces: readonly WorkoutPiece[], segments: readonly LinkedSegment[], hasLinkedSession: boolean, isOver = false,
): WorkoutStatus {
  if (!hasLinkedSession) return isOver ? { kind: "absent" } : { kind: "notYet" };
  if (pieces.length === 0) return { kind: "done" };
  const total = totalReps(pieces);
  const completed = rowedReps(pieces, segments).filter((r) => r !== null).length;
  return completed >= total ? { kind: "done" } : { kind: "partly", completed, total };
}
