// One piece of a land session as the editor holds it (PieceEditorSheet): what it is, its reps, then its optional targets.
// Times are held as milliseconds by DurationField, which reads the typed digits (DurationEntry); a rate is typed text so a
// half-typed or out-of-range one can show red.
import type { WorkoutPiece } from "../rules/calendarTypes";

/** The stroke rates a target can ask for (user, 2026-10-12). */
export const RATE_RANGE = { min: 10, max: 70 } as const;
export const REPS_RANGE = { min: 1, max: 30 } as const;
export const DISTANCE_RANGE = { min: 100, max: 100_000 } as const;
export const TIME_RANGE_MS = { min: 10_000, max: 7_200_000 } as const;
export const SPLIT_RANGE_MS = { min: 60_000, max: 300_000 } as const;

export interface PieceFields {
  kind: "distance" | "time";
  /** The distance as typed (metres). */
  distanceText: string;
  /** The time as read by DurationField. */
  timeMs: number | null;
  reps: number;
  restMs: number | null;
  rateMinText: string;
  rateMaxText: string;
  /** Null is Auto: each rower's own target from the Pace Engine. */
  splitMs: number | null;
}

export function pieceFields(piece: WorkoutPiece | null): PieceFields {
  return {
    kind: piece?.kind ?? "distance",
    distanceText: piece?.kind === "distance" ? String(piece.value) : "",
    timeMs: piece?.kind === "time" ? piece.value : null,
    reps: piece?.reps ?? 1,
    restMs: piece?.restMs ?? null,
    rateMinText: piece?.rateMin != null ? String(piece.rateMin) : "",
    rateMaxText: piece?.rateMax != null ? String(piece.rateMax) : "",
    splitMs: piece?.splitMs ?? null,
  };
}

/** The piece's value (metres or milliseconds) when it can be read and is in range, else null. */
export function pieceValue(f: PieceFields): number | null {
  if (f.kind === "distance") {
    const text = f.distanceText.trim();
    if (!/^\d+$/.test(text)) return null;
    const n = Number(text);
    return n >= DISTANCE_RANGE.min && n <= DISTANCE_RANGE.max ? n : null;
  }
  return f.timeMs !== null && f.timeMs >= TIME_RANGE_MS.min && f.timeMs <= TIME_RANGE_MS.max ? f.timeMs : null;
}

export function valueProblem(f: PieceFields): string | null {
  const empty = f.kind === "distance" ? f.distanceText.trim() === "" : f.timeMs === null;
  if (empty || pieceValue(f) !== null) return null;
  return f.kind === "distance" ? "Enter a distance between 100 and 100,000 m." : "Enter a time between 0:10 and 2:00:00.";
}

/** An optional rate: undefined when empty, null when it isn't a whole number from 10 to 70. */
function readRate(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= RATE_RANGE.min && n <= RATE_RANGE.max ? n : null;
}

export const rateInvalid = (text: string): boolean => readRate(text) === null;

export const ratesOutOfOrder = (f: PieceFields): boolean => {
  const min = readRate(f.rateMinText), max = readRate(f.rateMaxText);
  return typeof min === "number" && typeof max === "number" && min > max;
};

export function rateProblem(f: PieceFields): string | null {
  if (rateInvalid(f.rateMinText) || rateInvalid(f.rateMaxText)) {
    return `Invalid rate: enter a rate between ${RATE_RANGE.min} and ${RATE_RANGE.max}.`;
  }
  return ratesOutOfOrder(f) ? "The first rate is above the second." : null;
}

export function splitProblem(f: PieceFields): string | null {
  if (f.splitMs === null || (f.splitMs >= SPLIT_RANGE_MS.min && f.splitMs <= SPLIT_RANGE_MS.max)) return null;
  return "Enter a split between 1:00 and 5:00.";
}

export const pieceProblem = (f: PieceFields): string | null => valueProblem(f) ?? rateProblem(f) ?? splitProblem(f);

/** The piece as entered, or null while something can't be read. A single rate is the whole band (From alone is From–From). */
export function pieceFrom(f: PieceFields): WorkoutPiece | null {
  const value = pieceValue(f);
  if (value === null || pieceProblem(f) !== null) return null;
  const rateMin = readRate(f.rateMinText) ?? null;
  const rateMax = readRate(f.rateMaxText) ?? rateMin;
  return { kind: f.kind, value, reps: f.reps, restMs: f.restMs, rateMin, rateMax, splitMs: f.splitMs };
}
