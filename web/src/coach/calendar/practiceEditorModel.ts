// Port of Features/Calendar/PracticeEditorViewModel.swift (the fields, defaults, validation and the draft it saves)
// and of the two plan-item editors' rules (PlanExerciseEditor, PlanErgPieceEditor; decisions 39, 68, 116).
import { addDays, dayText, defaultEnd, earliestEnd, latestEnd } from "../rules/calendarRules";
import type { ExerciseLoad, PlanErgPiece, PlanExercise, PlanItem, Practice, PracticeKind, WaterSession } from "../rules/calendarTypes";
import { kindHasPlan } from "../rules/calendarTypes";
import type { PracticeDraft, Squad } from "./calendarTypes";
import { startOfDay } from "../rules/dates";

/** One item of the plan in the editor, with an id the editor keeps it by while it is moved or changed. */
export interface PlanEntry {
  id: string;
  item: PlanItem;
}

/** What an outing has besides a session's own details. */
export interface OutingFields {
  meetAt: string;
  plan: string;
}

export interface EditorState {
  title: string;
  place: string;
  /** Local midnight of the practice's day. */
  day: Date;
  /** "HH:mm". */
  start: string;
  end: string;
  squadIds: string[];
  repeats: boolean;
  /** Local midnight of the last day of the series. */
  repeatUntil: Date;
  remind: boolean;
  kind: PracticeKind;
  plan: PlanEntry[];
  rounds: number;
  /** Set for an outing (decision 130): where to meet and the plan for the water. */
  outing: OutingFields | null;
}

/** Quick picks for what an ordinary practice is. Weights and Circuits have their own options (decision 116). */
export const titles = ["Water", "Erg", "Land training"];

/** The "What" a new one starts with, and the editor's titles (PracticeKind). */
export const KIND_WORDS: Record<PracticeKind, { defaultTitle: string; newTitle: string; editTitle: string }> = {
  practice: { defaultTitle: "Session", newTitle: "New session", editTitle: "Edit session" },
  weights: { defaultTitle: "Weights", newTitle: "New gym session", editTitle: "Edit gym session" },
  mixed: { defaultTitle: "Circuits", newTitle: "New gym session", editTitle: "Edit gym session" },
};

const OUTING_WORDS = { defaultTitle: "Outing", newTitle: "New outing", editTitle: "Edit outing" };

export const wordsFor = (s: Pick<EditorState, "kind" | "outing">) => (s.outing ? OUTING_WORDS : KIND_WORDS[s.kind]);

/** A gym session's two kinds. */
export const GYM_KINDS: { value: PracticeKind; label: string }[] = [
  { value: "weights", label: "Weights" }, { value: "mixed", label: "Circuits" },
];

/** Weights or Circuits: a title the coach hasn't changed follows the choice. */
export function withKind(s: EditorState, kind: PracticeKind): EditorState {
  return { ...s, kind, title: s.title === KIND_WORDS[s.kind].defaultTitle ? KIND_WORDS[kind].defaultTitle : s.title };
}

/** The outing part of a saved session, or null when it opens as a plain one. Boats with a title of their own, or two lots
 * of boats, were linked to an ordinary session: saving that as an outing would overwrite them. */
export function outingOf(practice: Practice, waters: readonly WaterSession[]): OutingFields | null {
  if (practice.kind !== "practice" || practice.activity !== "water" || practice.cancelled || waters.length > 1) return null;
  const [water] = waters;
  if (!water) return { meetAt: "", plan: "" };
  return water.title.trim() === (practice.title ?? "").trim() ? { meetAt: water.meetAt ?? "", plan: water.plan ?? "" } : null;
}

/** What of an outing's own words the coach changed: its name, where to meet, the plan. */
export interface OutingChanges {
  title?: string;
  meetAt?: string;
  plan?: string;
}

/** The outing's words that changed, or null when none did and only the session needs saving. For the rest of a series only
 * these are written, so each week keeps what wasn't touched. */
export function outingChanges(now: EditorState, before: EditorState): OutingChanges | null {
  if (!now.outing) return null;
  const out: OutingChanges = {};
  if (now.title.trim() !== before.title.trim()) out.title = now.title;
  if (now.outing.meetAt !== (before.outing?.meetAt ?? "")) out.meetAt = now.outing.meetAt;
  if (now.outing.plan !== (before.outing?.plan ?? "")) out.plan = now.outing.plan;
  return Object.keys(out).length > 0 ? out : null;
}

/** What saving for the rest of a series does to the other weeks. */
export function seriesNote(changes: OutingChanges | null): string {
  if (!changes) return "Each session in the series keeps its own day.";
  const words = [changes.title !== undefined && "name", changes.meetAt !== undefined && "meeting place", changes.plan !== undefined && "plan"]
    .filter((w): w is string => w !== false);
  const list = words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  return `Each one keeps its own day. The rest of the series gets this ${list} in place of its own.`;
}

export const ROUNDS_RANGE = { min: 1, max: 20 };

/** Why a weights or mixed session can't be saved yet; null when it can. */
export function planProblem(kind: PracticeKind, plan: PlanItem[]): string | null {
  if (plan.length > 0) return null;
  if (kind === "weights") return "Add at least one exercise.";
  if (kind === "mixed") return "Add at least one exercise or erg piece.";
  return null;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** "HH:mm" of a date. */
export const hhmm = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** `day` at an "HH:mm" time. */
export function atTime(day: Date, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0, 0);
}


let entryCounter = 0;
export const newEntry = (item: PlanItem): PlanEntry => ({ id: `plan-${++entryCounter}`, item });

/** A new practice on `day`: 06:30 to 08:30, no repeat (until 8 weeks later when it is turned on), the club, reminders on. */
export function newState(day: Date, kind: PracticeKind = "practice", isOuting = false): EditorState {
  const first = startOfDay(day);
  const start = atTime(first, "06:30");
  return {
    title: kindHasPlan(kind) ? KIND_WORDS[kind].defaultTitle : "",
    place: "",
    day: first,
    start: hhmm(start),
    end: hhmm(defaultEnd(start)),
    squadIds: [],
    repeats: false,
    repeatUntil: addDays(first, 56),
    remind: true,
    kind,
    plan: [],
    rounds: 1,
    outing: isOuting ? { meetAt: "", plan: "" } : null,
  };
}

/** An existing practice as the editor shows it; `lastOfSeries` gives a series' Until. */
export function stateFrom(practice: Practice, lastOfSeries: Practice | null, waters: readonly WaterSession[] = []): EditorState {
  const day = startOfDay(practice.startsAt);
  return {
    title: practice.title ?? "",
    place: practice.place ?? "",
    day,
    start: hhmm(practice.startsAt),
    end: hhmm(practice.endsAt),
    squadIds: [...practice.squadIds],
    repeats: lastOfSeries !== null,
    repeatUntil: lastOfSeries ? startOfDay(lastOfSeries.startsAt) : addDays(day, 56),
    remind: practice.remind,
    kind: practice.kind,
    plan: practice.plan.map(newEntry),
    rounds: practice.rounds,
    outing: outingOf(practice, waters),
  };
}

/** Picking a start moves the end to two hours later (user, 2026-10-17). */
export function withStart(state: EditorState, start: string): EditorState {
  if (start === state.start) return state;
  return { ...state, start, end: hhmm(defaultEnd(atTime(state.day, start))) };
}

export const startsAt = (s: EditorState): Date => atTime(s.day, s.start);
export const endsAt = (s: EditorState): Date => atTime(s.day, s.end);

/** The Ends field's range: from a minute after the start to the end of that day ("HH:mm"). */
export function endRange(s: EditorState): { min: string; max: string } {
  const earliest = earliestEnd(startsAt(s));
  const latest = latestEnd(startsAt(s));
  return { min: hhmm(earliest), max: hhmm(latest.getTime() < earliest.getTime() ? earliest : latest) };
}

/** "On Tuesdays". */
export function repeatDayText(day: Date): string {
  return `On ${new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(day)}s`;
}

/** Everyone it's for, as near as the editor can tell before saving. */
export function audienceCount(s: EditorState, squads: Squad[], rowingMemberCount: number): number {
  if (s.squadIds.length === 0) return rowingMemberCount;
  const members = new Set<string>();
  for (const squad of squads) if (s.squadIds.includes(squad.id)) for (const id of squad.memberIds) members.add(id);
  return members.size;
}

/** The one thing stopping a save, or null. */
export function problem(s: EditorState, isNew: boolean, startsRepeating = false): string | null {
  if (endsAt(s).getTime() <= startsAt(s).getTime()) return "It has to end after it starts.";
  if (isNew && s.repeats && startOfDay(s.repeatUntil).getTime() < s.day.getTime()) {
    return "Repeat until a day on or after the first session.";
  }
  if (startsRepeating && startOfDay(s.repeatUntil).getTime() < addDays(s.day, 7).getTime()) {
    return "Repeat until a day at least a week after this session.";
  }
  return planProblem(s.kind, s.plan.map((e) => e.item));
}

/** The session without its Every week: whether anything else of it changed. */
export const withoutRepeat = (s: EditorState): EditorState => ({ ...s, repeats: false, repeatUntil: s.day });

export function toDraft(s: EditorState, isNew: boolean): PracticeDraft {
  return {
    title: s.title, place: s.place, startsAt: startsAt(s), endsAt: endsAt(s), squadIds: s.squadIds,
    repeatUntil: isNew && s.repeats ? s.repeatUntil : null, remind: s.remind, kind: s.kind,
  };
}

/** A plan with the item `moved` put where `target` is (a drag). */
export function moveEntry(plan: PlanEntry[], moved: string, target: string): PlanEntry[] {
  const from = plan.findIndex((e) => e.id === moved);
  const to = plan.findIndex((e) => e.id === target);
  if (from < 0 || to < 0 || from === to) return plan;
  const out = [...plan];
  const [entry] = out.splice(from, 1);
  out.splice(to, 0, entry);
  return out;
}

/** A plan with the item at `index` swapped with its neighbour (the ↑ ↓ buttons). */
export function swapEntries(plan: PlanEntry[], index: number, by: -1 | 1): PlanEntry[] {
  const other = index + by;
  if (index < 0 || other < 0 || other >= plan.length) return plan;
  const out = [...plan];
  [out[index], out[other]] = [out[other], out[index]];
  return out;
}

// MARK: - One exercise

/** Quick picks for an exercise's name. */
export const exerciseNames = ["Back squat", "Deadlift", "Bench pull", "Power clean", "Leg press", "Lunges", "Core"];

export interface ExerciseFields {
  name: string;
  sets: number;
  reps: number;
  unit: "reps" | "seconds";
  /** null = None. */
  loadKind: ExerciseLoad["kind"] | null;
  loadText: string;
  note: string;
}

export const EXERCISE_RANGES = { sets: { min: 1, max: 20 }, reps: { min: 1, max: 100 } };

const loadValue = (text: string): number | null => {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() === "" || Number.isNaN(n) ? null : n;
};

export function loadProblem(f: ExerciseFields): string | null {
  if ((f.loadKind !== "kg" && f.loadKind !== "percent") || f.loadText === "") return null;
  const value = loadValue(f.loadText);
  if (value === null) return "Enter the load as a number.";
  if (f.loadKind === "kg" && !(value >= 0.5 && value <= 500)) return "Enter a weight between 0.5 and 500 kg.";
  if (f.loadKind === "percent" && !(value >= 1 && value <= 150)) return "Enter a percentage between 1 and 150.";
  return null;
}

/** The exercise as entered, or null while it can't be saved. */
export function exerciseFrom(f: ExerciseFields): PlanExercise | null {
  const name = f.name.trim();
  if (name === "" || name.length > 40 || loadProblem(f) !== null) return null;
  let load: ExerciseLoad | null;
  if (f.loadKind === null) load = null;
  else if (f.loadKind === "bodyweight") load = { kind: "bodyweight", value: null };
  else {
    const value = loadValue(f.loadText);
    if (value === null) return null;
    load = { kind: f.loadKind, value };
  }
  const note = f.note.trim();
  return { type: "exercise", name, sets: f.sets, reps: f.reps, unit: f.unit, load, note: note === "" ? null : note.slice(0, 120) };
}

/** "40", "42.5". */
const shown = (n: number) => (Math.round(n) === n ? String(Math.trunc(n)) : n.toFixed(1));

export function exerciseFields(e: PlanExercise | null): ExerciseFields {
  return {
    name: e?.name ?? "", sets: e?.sets ?? 3, reps: e?.reps ?? 8, unit: e?.unit ?? "reps",
    loadKind: e?.load?.kind ?? null, loadText: e?.load?.value != null ? shown(e.load.value) : "", note: e?.note ?? "",
  };
}

// MARK: - One erg piece

/** The stroke rates an erg piece in a circuit can ask for (decision 116). */
export const RATE_RANGE = { min: 14, max: 50 };

export interface ErgFields {
  measure: "time" | "distance";
  /** Milliseconds for a time, typed digits for a distance. */
  timeMs: number | null;
  distanceText: string;
  rateText: string;
  note: string;
}

export function ergValue(f: ErgFields): number | null {
  if (f.measure === "time") return f.timeMs !== null && f.timeMs >= 10_000 && f.timeMs <= 7_200_000 ? f.timeMs : null;
  const n = Number(f.distanceText.trim());
  return /^\d+$/.test(f.distanceText.trim()) && n >= 100 && n <= 100_000 ? n : null;
}

export function ergValueProblem(f: ErgFields): string | null {
  const empty = f.measure === "time" ? f.timeMs === null : f.distanceText === "";
  if (empty || ergValue(f) !== null) return null;
  return f.measure === "distance" ? "Enter a distance between 100 and 100,000 m." : "Enter a time between 0:10 and 2:00:00.";
}

export function rateProblem(f: ErgFields): string | null {
  const text = f.rateText.trim();
  if (text === "") return null;
  const n = Number(text);
  if (!/^\d+$/.test(text) || n < RATE_RANGE.min || n > RATE_RANGE.max) {
    return `Invalid rate: enter a rate between ${RATE_RANGE.min} and ${RATE_RANGE.max}.`;
  }
  return null;
}

/** The piece as entered, or null while it can't be saved. */
export function ergFrom(f: ErgFields): PlanErgPiece | null {
  const value = ergValue(f);
  if (value === null || rateProblem(f) !== null) return null;
  const note = f.note.trim();
  const rate = f.rateText.trim() === "" ? null : Number(f.rateText.trim());
  return { type: "erg", measure: f.measure, value, rate, note: note === "" ? null : note.slice(0, 120) };
}

export function ergFields(p: PlanErgPiece | null): ErgFields {
  return {
    measure: p?.measure ?? "time",
    timeMs: p?.measure === "time" ? p.value : null,
    distanceText: p?.measure === "distance" ? String(p.value) : "",
    rateText: p?.rate != null ? String(p.rate) : "",
    note: p?.note ?? "",
  };
}

/** A string to compare the editor's state by, to know whether anything changed. */
export const snapshot = (s: EditorState): string =>
  JSON.stringify({ ...s, day: dayText(s.day), repeatUntil: dayText(s.repeatUntil), plan: s.plan.map((e) => e.item) });
