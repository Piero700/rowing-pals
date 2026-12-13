// Port of PredictionService.history / day / athlete / isShowable and DeclaredBestService.engineInputs: how a
// rower's logged sessions and typed-in bests become the Pace Engine's input. Pure, no DOM: it runs in the worker.

import { isTierName, makeSessionInput, type AthleteProfile, type Prediction, type SessionInput } from "../../paceEngine";

/** The cold-start Population Estimate stays hidden (decision 30), as on the iPhone. */
export const showsPopulationEstimate = false;

/** Days of sessions read: the engine's 90-day Paul's Law look-back (PredictionService.historyDays). */
export const historyDays = 90;

/** The columns `SessionRow` reads: PredictionService.sessionColumns, exactly. */
export const sessionColumns =
  "id, session_date, zone, rpe, segments(id, label, position, distance_m, time_ms, split_ms, rate, rep_distance_m), test_results(segment_id)";

export interface SegmentRow {
  id: string | null;
  label: string;
  position: number;
  distance_m: number;
  time_ms: number;
  split_ms: number | null;
  rate: number | null;
  rep_distance_m: number | null;
}

/** One `sessions` row with its segments, as read for the engine. */
export interface SessionRow {
  id: string;
  /** "YYYY-MM-DD", the rower's own calendar day. */
  session_date: string;
  zone: string | null;
  rpe: number | null;
  segments: SegmentRow[];
  /** The pieces that set a test result. */
  test_results?: { segment_id: string }[] | null;
}

/** A best the rower typed in (decision 64). */
export interface DeclaredBest {
  id: string;
  distance_m: number;
  time_ms: number;
  /** "YYYY-MM-DD": the day it was entered, which the engine treats as the day it was rowed. */
  set_on: string;
  user_id?: string | null;
}

/** `PredictionService.day`: "YYYY-MM-DD" as that LOCAL day, or null when it isn't a real date. Never
 *  `new Date("YYYY-MM-DD")`, which is UTC midnight and lands on the wrong day west of UTC. */
export function day(text: string): Date | null {
  const pieces = text.split("-");
  if (pieces.length !== 3 || !pieces.every((p) => /^\d+$/.test(p))) return null;
  const parts = pieces.map(Number);
  const [y, m, d] = parts;
  const date = new Date(2000, 0, 1);
  date.setFullYear(y, m - 1, d);
  date.setHours(0, 0, 0, 0);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

/** `PredictionService.isoDay`: a date as "YYYY-MM-DD" in the local calendar. */
export function isoDay(date: Date): string {
  const pad = (n: number, width: number) => String(n).padStart(width, "0");
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

/** `DeclaredBestService.engineInputs`: each best as one continuous all-out piece on the day it was entered. */
export function declaredInputs(bests: readonly DeclaredBest[]): SessionInput[] {
  const inputs: SessionInput[] = [];
  for (const best of bests) {
    const date = day(best.set_on);
    if (date === null) continue;
    inputs.push(
      makeSessionInput({
        id: `best-${best.id}`,
        date,
        distanceM: best.distance_m,
        tag: "AN",
        timeS: best.time_ms / 1000,
        repDistanceM: best.distance_m,
        declared: true,
      }),
    );
  }
  return inputs;
}

/** `PredictionService.history(from:)` plus the declared-best rows: each zoned session's MAIN segment(s) as pace
 *  pieces, never the session total, and every other segment as volume only (v1.7). A session's first main piece keeps
 *  the post's id; any further one adds its position, and a volume-only row adds "v" and its position. */
export function historyFrom(rows: readonly SessionRow[], declaredBests: readonly DeclaredBest[] = []): SessionInput[] {
  const history: SessionInput[] = [];
  for (const row of rows) {
    const date = day(row.session_date);
    if (date === null) continue;
    const tag = row.zone !== null && isTierName(row.zone) ? row.zone : null;
    const byPosition = (a: SegmentRow, b: SegmentRow) => a.position - b.position;
    // Warm-ups, cool-downs, extra pieces, and all of a zone-less post: minutes only.
    const volumeSegments = row.segments.filter((s) => tag === null || s.label !== "main").sort(byPosition);
    for (const segment of volumeSegments) {
      if (!(segment.distance_m > 0 && segment.time_ms > 0)) continue;
      history.push(
        makeSessionInput({
          id: `${row.id}-v${segment.position}`,
          date,
          distanceM: segment.distance_m,
          tag: "UT2",
          timeS: segment.time_ms / 1000,
          volumeOnly: true,
        }),
      );
    }
    if (tag === null) continue;
    const testSegmentIds = new Set((row.test_results ?? []).map((t) => t.segment_id));
    const mains = row.segments.filter((s) => s.label === "main").sort(byPosition);
    mains.forEach((segment, index) => {
      history.push(
        makeSessionInput({
          id: index === 0 ? row.id : `${row.id}-${segment.position}`,
          date,
          distanceM: segment.distance_m,
          tag,
          timeS: segment.time_ms / 1000,
          splitS: segment.split_ms === null ? null : segment.split_ms / 1000,
          strokeRate: segment.rate,
          // A test is one continuous piece: say so, or a 5k or 20-minute test reads as possible intervals.
          repDistanceM:
            segment.rep_distance_m ??
            (segment.id !== null && testSegmentIds.has(segment.id) ? segment.distance_m : null),
          rpe: row.rpe,
        }),
      );
    });
  }
  return [...history, ...declaredInputs(declaredBests)];
}

/** What the private-details read gives for one rower (`AthletePrivateService.Details`). */
export interface AthleteDetails {
  birth_date: string | null;
  weight_kg: number | null;
}

/** `PredictionService.athlete`: gender "M"/"F" plus birth date and weight; null with none of the three. Age is whole
 *  years completed on `asOf`'s day. */
export function athleteFrom(gender: string | null, details: AthleteDetails | undefined, asOf: Date): AthleteProfile | null {
  const sex = gender === "M" ? "male" : gender === "F" ? "female" : null;
  const birth = details?.birth_date ? day(details.birth_date) : null;
  let age: number | null = null;
  if (birth !== null) {
    age = asOf.getFullYear() - birth.getFullYear();
    const beforeBirthday =
      asOf.getMonth() < birth.getMonth() || (asOf.getMonth() === birth.getMonth() && asOf.getDate() < birth.getDate());
    if (beforeBirthday) age -= 1;
  }
  const weightKg = details?.weight_kg ?? null;
  if (sex === null && age === null && weightKg === null) return null;
  return { age, sex, weightKg };
}

/** `PredictionService.isShowable`: Insufficient Data never is; a Population Estimate only once it's switched on. */
export function isShowable(prediction: Prediction): boolean {
  switch (prediction.confidenceScore) {
    case "High":
    case "Medium":
    case "Low":
      return true;
    case "Population Estimate":
      return showsPopulationEstimate;
    case "Insufficient Data":
      return false;
  }
}
