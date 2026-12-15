// The shapes the calendar rules work on: camelCase versions of the iPhone's models
// (`Rowing Pals/Core/Models`), with ids as strings and dates as local `Date`s.

/** Core/Models/WeekStart: the club's first day of the week. */
export type WeekStart = "monday" | "sunday";

export type PracticeAnswer = "going" | "cant";
export type RegisterMark = "present" | "late" | "absent" | "excused";
export type PracticeKind = "practice" | "weights" | "mixed";

export interface ExerciseLoad {
  kind: "kg" | "percent" | "bodyweight";
  /** Kilograms or a percentage; null for bodyweight. */
  value: number | null;
}

export interface PlanExercise {
  type: "exercise";
  name: string;
  sets: number;
  /** Repetitions, or seconds when `unit` is "seconds". */
  reps: number;
  unit: "reps" | "seconds";
  load: ExerciseLoad | null;
  note: string | null;
}

export interface PlanErgPiece {
  type: "erg";
  measure: "time" | "distance";
  /** Milliseconds for a time, metres for a distance. */
  value: number;
  rate: number | null;
  note: string | null;
}

export type PlanItem = PlanExercise | PlanErgPiece;

export interface Practice {
  id: string;
  clubId: string;
  seriesId: string | null;
  startsAt: Date;
  endsAt: Date;
  title: string | null;
  place: string | null;
  remind: boolean;
  cancelled: boolean;
  createdBy: string | null;
  /** The squads it's for; empty for the whole club. */
  squadIds: string[];
  kind: PracticeKind;
  /** Outing or erg, as the database keeps it (decision 130); null or missing goes by the title. */
  activity?: "water" | "erg" | null;
  plan: PlanItem[];
  /** How many times the whole plan is done (a mixed session's rounds); 1 otherwise. */
  rounds: number;
}

export interface WaterSession {
  id: string;
  clubId: string;
  practiceId: string | null;
  eventId: string | null;
  title: string;
  startsAt: Date;
  endsAt: Date;
  meetAt: string | null;
  plan: string | null;
  createdBy: string | null;
}

/** Core/Models/WorkoutPiece: one effort of a land session (metres for a distance, milliseconds for a time). */
export interface WorkoutPiece {
  kind: "distance" | "time";
  value: number;
  reps: number;
  restMs: number | null;
  rateMin: number | null;
  rateMax: number | null;
  splitMs: number | null;
}

/** Core/Models/WorkoutAudience. */
export type WorkoutAudience = "club" | "squads" | "rowers";

export interface CoachWorkout {
  id: string;
  clubId: string;
  /** The session it is the plan of (decision 130); null or missing for one on its own. */
  practiceId?: string | null;
  /** Who set it; null when not read or the coach has gone. */
  createdBy?: string | null;
  title: string;
  /** "YYYY-MM-DD". */
  workoutDate: string;
  /** "HH:mm" or "HH:mm:ss". */
  startTime: string | null;
  /** The zone its day and time are in. */
  timeZone?: string | null;
  /** The coach's notes for rowers. */
  description?: string | null;
  /** The target zone ("UT2" … "AN"), when it was read. */
  zone?: string | null;
  /** A standard test's key ("2k") or a club test's on a test day. */
  testKey?: string | null;
  pieces?: WorkoutPiece[];
  /** Who it is for; the whole club when not read. */
  audience?: WorkoutAudience;
  /** The squads chosen, when the audience is squads. */
  squadIds?: string[];
  /** The rowers chosen, when the audience is rowers. */
  rowerIds?: string[];
}

export interface ClubEvent {
  id: string;
  clubId: string;
  kind: "race" | "event";
  name: string;
  /** "YYYY-MM-DD" local days. */
  firstDay: string;
  lastDay: string;
}

export interface ClubTerm {
  id: string;
  name: string;
  /** "YYYY-MM-DD". */
  startsOn: string;
  endsOn: string;
}

export interface PracticeResponse {
  practiceId: string;
  userId: string;
  answer: PracticeAnswer | null;
  reason: string | null;
  checkedInAt: Date | null;
}

export interface EventResponse {
  eventId: string;
  userId: string;
  canCome: boolean;
  reason: string | null;
}

export interface AttendanceMark {
  practiceId: string;
  userId: string;
  mark: RegisterMark;
  setBy: string | null;
  setAt: Date;
}

export interface AttendanceMarkLogEntry {
  practiceId: string;
  userId: string;
  mark: RegisterMark;
  setBy: string | null;
  setAt: Date;
}

export interface WorkoutAttendance {
  attended: number;
  set: number;
}

/** One chip in a day of the open week (decision 115). */
export type RowerChipKind = { type: "session"; icon: "dumbbell" | "water" | "stopwatch" | "calendar" } | { type: "race" };
export type RowerChipMark =
  | { type: "available" | "cant" | "open" | "attended" | "missed" | "none" }
  | { type: "availableCount"; count: number };
export interface RowerDayChipModel {
  time: string | null;
  kind: RowerChipKind;
  mark: RowerChipMark;
}

/** Where a tap leads (the cases the rower Calendar's default detail can return). */
export type AppRoute =
  | { kind: "practice"; id: string }
  | { kind: "event"; id: string }
  | { kind: "rowerWaterSession"; id: string };

/** Core/Models/RegisterMark: `counted` and `attended`. */
export const markCounted = (m: RegisterMark): boolean => m !== "excused";
export const markAttended = (m: RegisterMark): boolean => m === "present" || m === "late";

/** Core/Models/PracticeKind.hasPlan. */
export const kindHasPlan = (k: PracticeKind): boolean => k !== "practice";

/** Core/Models/RowingSide, RowerGender ("M"/"F" on the wire) and RowerCategory. */
export type RowingSide = "stroke" | "bow" | "both" | "cox";
export type RowerGender = "M" | "F";
export type RowerCategory = "novice" | "senior";

/** Core/Models/RowingSide.label. */
export const ROWING_SIDE_LABELS: Record<RowingSide, string> = {
  stroke: "Stroke side", bow: "Bow side", both: "Both", cox: "Cox",
};

/** Core/Models/ClubMember. */
export interface ClubMember {
  id: string;
  displayName: string;
  side: RowingSide | null;
  gender: RowerGender | null;
  category: RowerCategory | null;
}
