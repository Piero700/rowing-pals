// What the land session editor holds (NewWorkoutViewModel): everything a coach fills in, why Set or Save is unavailable,
// how many rowers it reaches, and the draft sent to `create_workout` / `update_workout`.
import { dayText, parseDay } from "../rules/calendarRules";
import type { ClubMember, CoachWorkout, WorkoutAudience, WorkoutPiece } from "../rules/calendarTypes";
import { catalogue, type TestEntry } from "../rowers/testLines";
import type { ClubTestRow } from "../rowers/rowersService";
import { autoTitle, customTitleOf, savedTitle } from "../rules/workoutRules";
import type { Squad } from "../calendar/calendarTypes";
import type { WorkoutDraft } from "./workoutService";

export const ZONES = ["UT2", "UT1", "AT", "TR", "AN"] as const;
/** The time "Add" puts in the Time row. */
export const DEFAULT_START = "06:30";

export interface EditorState {
  /** What the coach typed; empty while the title is written from the pieces. */
  customTitle: string;
  day: Date;
  /** "HH:mm", or null for no set time. */
  start: string | null;
  description: string;
  zone: string;
  pieces: WorkoutPiece[];
  isTestDay: boolean;
  testKey: string | null;
  audience: WorkoutAudience;
  squadIds: string[];
  rowerIds: string[];
}

export function newState(day: Date): EditorState {
  return {
    customTitle: "", day, start: null, description: "", zone: "UT2", pieces: [], isTestDay: false, testKey: null,
    audience: "club", squadIds: [], rowerIds: [],
  };
}

/** A workout's values put in the form, for editing. */
export function stateFrom(workout: CoachWorkout): EditorState {
  const day = parseDay(workout.workoutDate) ?? new Date();
  return {
    customTitle: customTitleOf(workout),
    day,
    start: workout.startTime ? workout.startTime.slice(0, 5) : null,
    description: workout.description ?? "",
    zone: (ZONES as readonly string[]).includes(workout.zone ?? "") ? (workout.zone as string) : "UT2",
    pieces: [...(workout.pieces ?? [])],
    isTestDay: workout.testKey != null,
    testKey: workout.testKey ?? null,
    audience: workout.audience ?? "club",
    squadIds: [...(workout.squadIds ?? [])],
    rowerIds: [...(workout.rowerIds ?? [])],
  };
}

/** The tests a test day can be: the standard nine, then the club's own (and a saved one the club has since dropped). */
export function testsFor(club: readonly ClubTestRow[], keep: string | null): TestEntry[] {
  const all = catalogue(club);
  return keep !== null && !all.some((t) => t.key === keep) ? [...all, { key: keep, label: keep, isDurationBased: false }] : all;
}

export const testLabel = (tests: readonly TestEntry[], key: string | null): { label: string } | null => {
  const found = tests.find((t) => t.key === key);
  return found ? { label: found.label } : null;
};

export const autoTitleOf = (s: EditorState, tests: readonly TestEntry[]): string =>
  autoTitle(s.pieces, s.isTestDay ? testLabel(tests, s.testKey) : null);

export const titleOf = (s: EditorState, tests: readonly TestEntry[]): string => savedTitle(s.customTitle, autoTitleOf(s, tests));

/** Why Set or Save is unavailable, or null. */
export function problem(s: EditorState, tests: readonly TestEntry[]): string | null {
  if (titleOf(s, tests).trim() === "") return "Add a piece, or give the session a title.";
  if (s.isTestDay && s.testKey === null) return "Choose the test.";
  if (s.audience === "squads" && s.squadIds.length === 0) return "Choose at least one squad.";
  if (s.audience === "rowers" && s.rowerIds.length === 0) return "Choose at least one rower.";
  return null;
}

/** How many rowers get it (and its alert). */
export function recipientCount(s: EditorState, squads: readonly Squad[], members: readonly ClubMember[]): number {
  const rowing = new Set(members.map((m) => m.id));
  if (s.audience === "club") return rowing.size;
  if (s.audience === "rowers") return new Set(s.rowerIds).size;
  const reached = new Set<string>();
  for (const squad of squads) if (s.squadIds.includes(squad.id)) for (const id of squad.memberIds) if (rowing.has(id)) reached.add(id);
  return reached.size;
}

export function toDraft(s: EditorState, tests: readonly TestEntry[]): WorkoutDraft {
  return {
    title: titleOf(s, tests), date: s.day, startTime: s.start, description: s.description,
    zone: s.zone, testKey: s.isTestDay ? s.testKey : null, pieces: s.pieces, audience: s.audience,
    squadIds: s.squadIds, rowerIds: s.rowerIds,
  };
}

/** A string to compare the editor's state by, to know whether anything changed. */
export const snapshot = (s: EditorState): string => JSON.stringify({ ...s, day: dayText(s.day) });
