// What the land session editor holds (NewWorkoutViewModel): everything a coach fills in, why Set or Save is unavailable,
// how many rowers it reaches, and the draft sent to `create_workout` / `update_workout`.
import { dayText, parseDay } from "../rules/calendarRules";
import type { ClubMember, CoachWorkout, Practice, WorkoutAudience, WorkoutPiece } from "../rules/calendarTypes";
import { catalogue, type TestEntry } from "../rowers/testLines";
import type { ClubTestRow } from "../rowers/rowersService";
import { autoTitle, customTitleOf, savedTitle } from "../rules/workoutRules";
import type { Squad } from "../calendar/calendarTypes";
import { atTime } from "../calendar/practiceEditorModel";
import { startsInside } from "../rules/practiceFold";
import type { AskDraft, WorkoutDraft } from "./workoutService";

export const ZONES = ["UT2", "UT1", "AT", "TR", "AN"] as const;
/** The time "Add" puts in the Time row. */
export const DEFAULT_START = "06:30";
/** How long a session that asks lasts unless changed, and how long it can (`save_erg_session`). */
export const DEFAULT_MINUTES = 90;
export const MINUTES_RANGE = { min: 10, max: 600 };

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
  /** "Ask rowers if they can come"; null until the coach chooses (decision 130). */
  ask: boolean | null;
  /** As typed. */
  minutes: string;
  place: string;
  remind: boolean;
}

export function newState(day: Date): EditorState {
  return {
    customTitle: "", day, start: DEFAULT_START, description: "", zone: "UT2", pieces: [], isTestDay: false, testKey: null,
    audience: "club", squadIds: [], rowerIds: [], ask: null, minutes: String(DEFAULT_MINUTES), place: "", remind: true,
  };
}

/** A workout's values put in the form, for editing, with the session that asks for its answers if it has one. */
export function stateFrom(workout: CoachWorkout, asks: Practice | null = null): EditorState {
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
    ask: asks !== null,
    minutes: asks ? String(Math.round((asks.endsAt.getTime() - asks.startsAt.getTime()) / 60_000)) : String(DEFAULT_MINUTES),
    place: asks?.place ?? "",
    remind: asks?.remind ?? true,
  };
}

/** Why rowers can't be asked, or null when they can. `asking` is whether they already are. */
export function askBlocked(s: EditorState, now: Date, asking: boolean): string | null {
  if (s.audience === "rowers") return "Only a session for the club or its squads can ask who can come.";
  if (s.start === null) return "Add a time to ask rowers if they can come.";
  if (!asking && atTime(s.day, s.start).getTime() <= now.getTime()) return "This time has passed, so there’s nobody to ask.";
  return null;
}

/** The session already asking everyone this one is for, at this time, which it would go inside: an erg or a plain one,
 * never an outing or a gym session. Another squad's session at the same time is a separate one. */
export function alreadyAsking(s: EditorState, practices: readonly Practice[]): Practice | null {
  if (s.start === null) return null;
  const start = atTime(s.day, s.start);
  const coversAll = (p: Practice) =>
    p.squadIds.length === 0 || (s.audience === "squads" && s.squadIds.length > 0 && s.squadIds.every((id) => p.squadIds.includes(id)));
  return practices.find((p) => !p.cancelled && p.kind === "practice" && p.activity !== "water" && startsInside(p, start) && coversAll(p)) ?? null;
}

/** Whether saving asks rowers: on unless the coach turned it off, or they are asked already by another session. */
export const willAsk = (s: EditorState, now: Date, asking: boolean, other: Practice | null): boolean =>
  askBlocked(s, now, asking) === null && (s.ask ?? other === null);

export const minutesOf = (s: EditorState): number | null => {
  const n = Number(s.minutes.trim());
  return /^\d+$/.test(s.minutes.trim()) && n >= MINUTES_RANGE.min && n <= MINUTES_RANGE.max ? n : null;
};

export const askDraft = (s: EditorState, ask: boolean): AskDraft => ({
  ask, minutes: minutesOf(s) ?? DEFAULT_MINUTES, place: s.place, remind: s.remind,
});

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
export function problem(s: EditorState, tests: readonly TestEntry[], asks = false): string | null {
  if (titleOf(s, tests).trim() === "") return "Add a piece, or give the session a title.";
  if (s.isTestDay && s.testKey === null) return "Choose the test.";
  if (s.audience === "squads" && s.squadIds.length === 0) return "Choose at least one squad.";
  if (s.audience === "rowers" && s.rowerIds.length === 0) return "Choose at least one rower.";
  if (asks && minutesOf(s) === null) return "A session lasts from 10 to 600 minutes.";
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
