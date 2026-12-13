// The parts of Core/Services/WorkoutRules.swift the share picture needs: how a land session's pieces read as text.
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
