// Port of WorkoutResultsViewModel's rows (decisions 49, 51): everyone a workout is for, done / partly / not yet / absent,
// each rep's split against that rower's own target. Pure: no DOM, no network.
import type { Prediction } from "../../paceEngine/prediction";
import { splitOf } from "../compare/compareRules";
import type { RosterData } from "../predictions/rosterData";
import type { CoachWorkout } from "../rules/calendarTypes";
import {
  rateText, rowedReps, splitTenthsText, statuses, targetSplitMs, zone, type WorkoutLinkedSession, type WorkoutStatus,
} from "../rules/workoutRules";

export interface RepCell {
  index: number;
  /** Null when the rep wasn't rowed. */
  splitMs: number | null;
  targetMs: number | null;
}

export interface ResultRow {
  id: string;
  name: string;
  status: WorkoutStatus;
  /** "Target 1:42.0 /500m · rate 26–28". */
  targetText: string;
  reps: RepCell[];
}

export type ResultFilter = "all" | "done" | "notYet";

const order = (s: WorkoutStatus): number => (s.kind === "done" ? 0 : s.kind === "partly" ? 1 : s.kind === "notYet" ? 2 : 3);

/** The first piece's target for this rower, and the workout's rate band. A rower with no showable prediction has the iPhone's "No target yet" wording. */
function targetText(workout: CoachWorkout, twoK: number | null, predictionsFailed: boolean): string {
  const pieces = workout.pieces ?? [];
  const parts: string[] = [];
  if (pieces.length > 0) {
    const target = targetSplitMs(pieces[0], zone(workout), twoK);
    // When the run itself failed the missing target is the failure's, not a lack of sessions.
    if (target !== null) parts.push(`Target ${splitTenthsText(target)} /500m`);
    else parts.push(predictionsFailed ? "Target — /500m" : "No target yet: not enough erg posts for a prediction");
  }
  const rate = rateText(pieces);
  if (rate !== null) parts.push(`rate ${rate}`);
  return parts.length === 0 ? "No target set" : parts.join(" · ");
}

/** One row per rower the workout is for: done first, then partly, not yet, absent, each by name. `predictions` are the
 *  roster's (rower → day → showable prediction or null) as of today (as on the iPhone). */
export function resultRows(o: {
  workout: CoachWorkout;
  audience: ReadonlySet<string>;
  sessions: readonly WorkoutLinkedSession[];
  roster: RosterData;
  predictions: ReadonlyMap<string, ReadonlyMap<string, Prediction | null>>;
  today: string;
  /** The prediction run failed: Auto targets show "—" (the page shows why). */
  predictionsFailed?: boolean;
}): ResultRow[] {
  const { workout, audience, sessions, roster, predictions, today, predictionsFailed = false } = o;
  const pieces = workout.pieces ?? [];
  const wanted = pieces.flatMap((p) => Array.from({ length: Math.max(1, p.reps) }, () => p));
  const marks = statuses(workout, audience, sessions, today);
  const zoneName = zone(workout);
  const rows = roster.profiles.filter((p) => audience.has(p.id)).map((rower): ResultRow => {
    const prediction = predictions.get(rower.id)?.get(today) ?? null;
    const twoK = splitOf(prediction);
    const mine = sessions.filter((s) => s.workoutId === workout.id && s.userId === rower.id).flatMap((s) => s.segments);
    const rowed = rowedReps(pieces, mine);
    return {
      id: rower.id,
      name: rower.display_name,
      status: marks.get(rower.id) ?? { kind: "notYet" },
      targetText: targetText(workout, twoK, predictionsFailed),
      reps: wanted.map((piece, index) => ({
        index, splitMs: rowed[index]?.splitMs ?? null, targetMs: targetSplitMs(piece, zoneName, twoK),
      })),
    };
  });
  return rows.sort((a, b) => order(a.status) - order(b.status) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** What a filter keeps: Done is the done; Not yet (Absent once the day is over) is everyone who isn't done. */
export function shownRows(rows: readonly ResultRow[], filter: ResultFilter): ResultRow[] {
  if (filter === "done") return rows.filter((r) => r.status.kind === "done");
  if (filter === "notYet") return rows.filter((r) => r.status.kind !== "done");
  return [...rows];
}

export const counts = (rows: readonly ResultRow[]) => ({
  done: rows.filter((r) => r.status.kind === "done").length,
  partly: rows.filter((r) => r.status.kind === "partly").length,
  notYet: rows.filter((r) => r.status.kind === "notYet" || r.status.kind === "absent").length,
});
