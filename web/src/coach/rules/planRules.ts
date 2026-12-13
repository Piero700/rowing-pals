// Port of Core/Services/PlanRules.swift (decision 116): how a weights or mixed session's plan reads, and
// what the practice says about itself in the calendars. Also the stored plan's JSON reading
// (Core/Models/PlanItem.LossyList, PlanExercise.init(from:), Practice.init(from:)).

import type { ExerciseLoad, PlanErgPiece, PlanExercise, PlanItem, Practice, PracticeKind } from "./calendarTypes";

/** "Back squat", or "Erg" for an erg piece. */
export function title(item: PlanItem): string {
  return item.type === "exercise" ? item.name : "Erg";
}

/** "4 × 6 · 70%", "3 × 45 s · Bodyweight", "20:00 · rate 20", "2,000m". */
export function detail(item: PlanItem): string {
  if (item.type === "exercise") {
    const reps = item.unit === "seconds" ? `${item.reps} s` : `${item.reps}`;
    const amount = `${item.sets} × ${reps}`;
    const load = item.load ? loadText(item.load) : null;
    return load === null ? amount : `${amount} · ${load}`;
  }
  const value = item.measure === "distance" ? `${grouped(item.value)}m` : minutesAndSeconds(item.value);
  return item.rate === null ? value : `${value} · rate ${item.rate}`;
}

/** The coach's note on an item, if any. */
export function note(item: PlanItem): string | null {
  return item.note;
}

/** "70%", "40 kg", "42.5 kg", "Bodyweight"; null for a load with no number where one is needed. */
export function loadText(load: ExerciseLoad): string | null {
  if (load.kind === "bodyweight") return "Bodyweight";
  if (load.value === null) return null;
  return load.kind === "kg" ? `${number(load.value)} kg` : `${number(load.value)}%`;
}

/** The calendars' line under the title: "5 exercises", "3 rounds"; null for an ordinary practice. */
export function summary(practice: Pick<Practice, "kind" | "plan" | "rounds">): string | null {
  if (practice.kind === "practice") return null;
  if (practice.kind === "weights") {
    const count = practice.plan.length;
    return count === 1 ? "1 exercise" : `${count} exercises`;
  }
  return practice.rounds === 1 ? "1 round" : `${practice.rounds} rounds`;
}

/** The plan card's heading: "3 rounds of" for a mixed session done more than once, else "Plan". */
export function heading(practice: Pick<Practice, "kind" | "rounds">): string {
  return practice.kind === "mixed" && practice.rounds > 1 ? `${practice.rounds} rounds of` : "Plan";
}

/** "40", "42.5". */
function number(value: number): string {
  return Math.round(value) === value ? String(Math.trunc(value)) : value.toFixed(1);
}

/** "2,000". */
function grouped(value: number): string {
  return value.toLocaleString("en-GB");
}

/** "20:00" — minutes as rowers say them, as set workouts show a time piece. */
function minutesAndSeconds(ms: number): string {
  const seconds = Math.trunc(ms / 1000);
  return `${Math.trunc(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// MARK: - Stored as JSON

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function decodeLoad(v: unknown): ExerciseLoad | null {
  if (!isObject(v) || (v.kind !== "kg" && v.kind !== "percent" && v.kind !== "bodyweight")) return null;
  return { kind: v.kind, value: typeof v.value === "number" ? v.value : null };
}

/** One stored plan item, or null for a kind this version doesn't know. */
export function decodePlanItem(v: unknown): PlanItem | null {
  if (!isObject(v)) return null;
  if (v.type === "exercise" && typeof v.name === "string") {
    const exercise: PlanExercise = {
      type: "exercise",
      name: v.name,
      sets: Math.max(1, typeof v.sets === "number" ? v.sets : 1),
      reps: Math.max(1, typeof v.reps === "number" ? v.reps : 1),
      unit: v.unit === "seconds" ? "seconds" : "reps",
      load: decodeLoad(v.load),
      note: typeof v.note === "string" ? v.note : null,
    };
    return exercise;
  }
  if (v.type === "erg" && (v.measure === "time" || v.measure === "distance") && typeof v.value === "number") {
    const piece: PlanErgPiece = {
      type: "erg",
      measure: v.measure,
      value: v.value,
      rate: typeof v.rate === "number" ? v.rate : null,
      note: typeof v.note === "string" ? v.note : null,
    };
    return piece;
  }
  return null;
}

/** A stored plan, skipping any item this version doesn't know (a newer app may add kinds), so the
 * practice around it still opens. */
export function decodePlan(v: unknown): PlanItem[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((item) => decodePlanItem(item) ?? []);
}

/** The columns a practice row may lack before docs/migrations/2026-12-04-weights-mixed-sessions.sql has
 * run: no kind means an ordinary practice, no plan an empty one, no rounds one round. */
export function planColumns(row: Json): { kind: PracticeKind; plan: PlanItem[]; rounds: number } {
  const kind = row.kind === "weights" || row.kind === "mixed" || row.kind === "practice" ? row.kind : "practice";
  const rounds = typeof row.rounds === "number" ? Math.max(1, row.rounds) : 1;
  return { kind, plan: decodePlan(row.plan), rounds };
}
