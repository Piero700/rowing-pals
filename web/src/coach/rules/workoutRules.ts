// Port of Core/Services/WorkoutRules.swift (decisions 39, 49-51, 57): the arithmetic behind set workouts, free of the
// network: which linked pieces count as which rep, done / partly / not yet / absent, each rower's target split, the
// wording the cards share and the days. Also the bits of WorkoutsText, WorkoutService.statuses, NewWorkoutViewModel
// (the title written from the pieces), DraftSegment (any two of distance, time and split) and PaceDisplay (watts)
// that Rowing PalsTests/WorkoutRulesTests.swift covers.
import { tierNamed, zoneTargetSplit, type TierName } from "../../paceEngine";
import { dayLabel, parseDay } from "./calendarRules";
import { metresText } from "../../lib/format";
import { roundHalfAway } from "./coachingRules";
import type { CoachWorkout, WorkoutPiece } from "./calendarTypes";

const pad = (n: number) => String(n).padStart(2, "0");

/** "2,000 m", or a time in minutes as rowers say it: "20:00", "60:00". */
export function valueText(piece: WorkoutPiece): string {
  if (piece.kind === "distance") return metresText(piece.value);
  const seconds = Math.floor(piece.value / 1000);
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}

/** The editor's row title: "3 × 2,000 m". */
export const pieceTitle = (piece: WorkoutPiece): string => `${Math.max(1, piece.reps)} × ${valueText(piece)}`;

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

/** The pieces in one line: "3 × 2,000 m", "1 × 60:00". */
export function piecesSummary(pieces: readonly WorkoutPiece[]): string | null {
  return pieces.length === 0 ? null : pieces.map(pieceTitle).join(" + ");
}

/** The same line as the iPhone app saves it in a title ("3 × 2,000m"). It is stored and compared with what is stored, so
 * it keeps the app's exact form; everything shown uses `piecesSummary`. */
const storedSummary = (pieces: readonly WorkoutPiece[]): string | null => piecesSummary(pieces)?.replace(/ m\b/g, "m") ?? null;

/** "1:42", or "2:05.4" with a tenth. */
export function splitText(ms: number): string {
  const tenths = roundHalfAway(ms / 100);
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

// MARK: - Statuses of a workout's audience (WorkoutService.statuses)

/** One session linked to a workout, with its pieces (WorkoutService.LinkedSession). */
export interface WorkoutLinkedSession {
  userId: string;
  workoutId: string;
  segments: readonly LinkedSegment[];
}

/** Each rower's status on a workout, from its audience and linked sessions; anyone without a linked session once its day
 *  is over is absent (decision 57). `today` is the viewer's own "YYYY-MM-DD". */
export function statuses(
  workout: Pick<CoachWorkout, "id" | "workoutDate"> & { pieces?: readonly WorkoutPiece[] },
  audience: Iterable<string>, sessions: readonly WorkoutLinkedSession[], today: string,
): Map<string, WorkoutStatus> {
  const over = isOver(workout, today);
  const result = new Map<string, WorkoutStatus>();
  for (const rower of audience) {
    const mine = sessions.filter((s) => s.workoutId === workout.id && s.userId === rower);
    result.set(rower, status(workout.pieces ?? [], mine.flatMap((s) => s.segments), mine.length > 0, over));
  }
  return result;
}

// MARK: - Targets (decision 51)

/** The zone a workout is rowed in: its own, AN on a test day, UT2 when none was chosen. */
export function zone(workout: Pick<CoachWorkout, "testKey" | "zone">): TierName {
  if (isTestDay(workout)) return "AN";
  const named = workout.zone;
  return named === "AN" || named === "TR" || named === "AT" || named === "UT1" || named === "UT2" ? named : "UT2";
}

/** A workout set for a test (a standard test's key or "club:<id>"). */
export const isTestDay = (workout: Pick<CoachWorkout, "testKey">): boolean => workout.testKey != null;

/** The split a rower should hold on `piece`: the coach's own if set, else the rower's from the Pace Engine, their predicted
 *  2k split taken to this zone and distance (decision 51; "Auto" in the editor). Null without either. A time piece's
 *  distance is found from the split itself. `twoKSplitSeconds` is a rower's showable predicted 2k split, null without. */
export function targetSplitMs(piece: WorkoutPiece, zoneName: TierName, twoKSplitSeconds: number | null): number | null {
  if (piece.splitMs !== null) return piece.splitMs;
  if (twoKSplitSeconds === null || !(twoKSplitSeconds > 0)) return null;
  let seconds: number;
  if (piece.kind === "distance") {
    seconds = zoneTargetSplit(twoKSplitSeconds, zoneName, piece.value);
  } else {
    const pieceSeconds = piece.value / 1000;
    let split = twoKSplitSeconds + tierNamed(zoneName).offset;
    for (let i = 0; i < 3; i++) split = zoneTargetSplit(twoKSplitSeconds, zoneName, (pieceSeconds * 500) / split);
    seconds = split;
  }
  return roundHalfAway(seconds * 10) * 100;
}

/** "−0.2" (faster) or "+0.4" (slower), seconds per 500m. */
export function deltaText(rowedMs: number, targetMs: number): string {
  const tenths = roundHalfAway((rowedMs - targetMs) / 100);
  const abs = Math.abs(tenths);
  return `${tenths < 0 ? "−" : "+"}${Math.trunc(abs / 10)}.${abs % 10}`;
}

// MARK: - More wording

/** "Rest 5:00 · rate 26–28 · split 1:42", or null with none of them. */
export function pieceDetail(piece: WorkoutPiece): string | null {
  const parts: string[] = [];
  if (piece.restMs !== null && piece.restMs > 0) parts.push(`rest ${clock(piece.restMs)}`);
  const rate = pieceRateText(piece);
  if (rate !== null) parts.push(`rate ${rate}`);
  if (piece.splitMs !== null) parts.push(`split ${splitText(piece.splitMs)}`);
  if (parts.length === 0) return null;
  const text = parts.join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "1:42.0": always to the tenth, for comparing rowed splits. */
export function splitTenthsText(ms: number): string {
  const tenths = roundHalfAway(ms / 100);
  return `${Math.floor(tenths / 600)}:${pad(Math.floor((tenths % 600) / 10))}.${tenths % 10}`;
}

/** Who a workout is for (WorkoutsText.audience): "Whole club", the squads or up to two names, then "N and k more". */
export function audienceText(
  workout: Pick<CoachWorkout, "audience" | "squadIds" | "rowerIds" | "testKey">,
  squads: Readonly<Record<string, string>>, names: Readonly<Record<string, string>>,
): string {
  const sorted = (ids: readonly string[] | undefined, by: Readonly<Record<string, string>>) =>
    (ids ?? []).map((id) => by[id]).filter((n): n is string => n !== undefined).sort(compareText);
  let who: string;
  switch (workout.audience ?? "club") {
    case "club":
      who = "Whole club";
      break;
    case "squads": {
      const chosen = sorted(workout.squadIds, squads);
      who = chosen.length === 0 ? "Squads" : chosen.join(", ");
      break;
    }
    case "rowers": {
      const chosen = sorted(workout.rowerIds, names);
      if (chosen.length === 0) who = "Rowers";
      else if (chosen.length <= 2) who = chosen.join(" and ");
      else who = `${chosen[0]} and ${chosen.length - 1} more`;
      break;
    }
  }
  return isTestDay(workout) ? `${who} · test day` : who;
}

/** Swift's `String <` on plain names: by code unit. */
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// MARK: - Days and sections

export type WorkoutSection = "today" | "upcoming" | "past";

/** Whether the workout's day has gone: it can't be logged any more, and anyone without a linked session is absent
 *  (decision 57). `today` is the viewer's own "YYYY-MM-DD". */
export const isOver = (workout: Pick<CoachWorkout, "workoutDate">, today: string): boolean => workout.workoutDate < today;

/** Which of the Workouts page's three lists a workout is in. */
export function section(workout: Pick<CoachWorkout, "workoutDate">, today: string): WorkoutSection {
  if (workout.workoutDate === today) return "today";
  return workout.workoutDate > today ? "upcoming" : "past";
}

// MARK: - The title written from the pieces (NewWorkoutViewModel)

/** The title written from the pieces ("4 × 500m"), or from the test on a test day with no pieces ("2k test"). */
export function autoTitle(pieces: readonly WorkoutPiece[], test: { label: string } | null = null): string {
  if (test !== null && pieces.length === 0) return `${test.label} test`;
  return storedSummary(pieces) ?? "";
}

/** The title that's saved: the coach's own, else the one written from the pieces. */
export function savedTitle(customTitle: string, auto: string): string {
  const typed = customTitle.trim();
  return typed === "" ? auto : typed;
}

/** The custom title an edit starts with: a title that's just the pieces' own words stays written from them. */
export const customTitleOf = (workout: Pick<CoachWorkout, "title" | "pieces">): string =>
  workout.title === storedSummary(workout.pieces ?? []) ? "" : workout.title;

// MARK: - Any two of distance, time and split (decision 58; DraftSegment, PaceDisplay)

/** The time a split takes over a distance, to the tenth of a second: 1:45.0 over 2,000 m is 7:00.0. */
export function draftTimeMs(splitMs: number, distanceM: number): number {
  if (!(splitMs > 0) || !(distanceM > 0)) return 0;
  return roundHalfAway((splitMs * distanceM) / 500 / 100) * 100;
}

/** The whole metres a split covers in a time: 2:00.0 for 30:00 is 7,500 m. */
export function draftDistanceM(timeMs: number, splitMs: number): number {
  if (!(timeMs > 0) || !(splitMs > 0)) return 0;
  return roundHalfAway((timeMs / splitMs) * 500);
}

/** Watts for a split, Concept2's `watts = 2.80 / pace³` (pace in seconds per metre). */
export function watts(splitMs: number): number {
  if (!(splitMs > 0)) return 0;
  return roundHalfAway(2.8 / Math.pow(splitMs / 1000 / 500, 3));
}

/** The split for typed watts, the same formula turned round, to the tenth of a second; null for no watts. */
export function splitMsOfWatts(w: number): number | null {
  if (!(w > 0)) return null;
  return roundHalfAway(Math.pow(2.8 / w, 1 / 3) * 500 * 10) * 100;
}
