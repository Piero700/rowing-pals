// Port of Core/Services/CoachingRules.swift (decisions 34, 39, 43, 62), CoachFlag, RosterSort, WorkoutAttendance and
// CoachRowerText: the arithmetic behind Coaching, free of the network. Days are the browser's local calendar days;
// weeks start on the club's day (`startsOn`, decision 69).

import type { Prediction, TierName } from "../../paceEngine";
import { allTiers, isTierName, tierNamed } from "../../paceEngine";
import type { ClubRole } from "../../setup/setupService";
import type { AttendanceMark, CoachWorkout, WorkoutAttendance } from "./calendarTypes";
import { markAttended, markCounted } from "./calendarTypes";
import { type WeekStart, addDays, weekStart } from "./calendarRules";

/** Days of history read for the list: the Pace Engine's 30-day window plus enough to tell a lapsed rower from a new one. */
export const historyDays = 60;
/** No session for this many days or more raises a flag (decision 39). */
export const noSessionDays = 10;

/** Swift's `.rounded()`: halves go away from zero (JS `Math.round` takes them up). */
export const roundHalfAway = (x: number) => {
  const rounded = Math.sign(x) * Math.round(Math.abs(x));
  // A small negative rounds to -0, which prints and compares as a stray sign: it is 0.
  return rounded === 0 ? 0 : rounded;
};
/** Whole local days as a number, immune to a 23- or 25-hour day. */
const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "accent" });

/** One seventh of the weekly target for each day of the week that has ended; nothing on its first day. */
export function proRataTargetM(weeklyTargetM: number, asOf: Date, startsOn: WeekStart): number {
  if (weeklyTargetM <= 0) return 0;
  const start = weekStart(asOf, startsOn);
  const today = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  // Local calendar days between, immune to a 23- or 25-hour day.
  const between = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
    Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000);
  const completedDays = Math.min(7, Math.max(0, between));
  return Math.trunc((weeklyTargetM * completedDays) / 7);
}

/** Each register mark counts as one more set, Present and Late as attended; Excused is left out (decision 39). */
export function addingPractices(
  marks: Pick<AttendanceMark, "userId" | "mark">[],
  attendance: Record<string, WorkoutAttendance>,
): Record<string, WorkoutAttendance> {
  const result: Record<string, WorkoutAttendance> = {};
  for (const [id, a] of Object.entries(attendance)) result[id] = { ...a };
  for (const m of marks) {
    if (!markCounted(m.mark)) continue;
    const entry = (result[m.userId] ??= { attended: 0, set: 0 });
    entry.set += 1;
    if (markAttended(m.mark)) entry.attended += 1;
  }
  return result;
}

/** Metres short of the pro-rata target; 0 when on track. */
export function shortfallM(weekMetres: number, weeklyTargetM: number, asOf: Date, startsOn: WeekStart): number {
  return Math.max(0, proRataTargetM(weeklyTargetM, asOf, startsOn) - weekMetres);
}

// MARK: - Rowers and flags

/** One rower on the Rowers list (CoachRower): this week against their target, their 2k, the prediction and any flags. */
export interface CoachRower {
  id: string;
  displayName: string;
  avatarPath: string | null;
  category: string;
  gender: string | null;
  isPrivate: boolean;
  isCoach: boolean;
  /** The squads they're in, by name, alphabetical. */
  squadNames: string[];
  squadIds: string[];
  weekMetres: number;
  weekSessions: number;
  weeklyTargetM: number;
  /** Days since their last session; null when there's none in the window read. */
  daysSinceSession: number | null;
  /** Best 2k, milliseconds. */
  twoKBestMs: number | null;
  prediction: Prediction | null;
  flags: CoachFlag[];
  shortfallM: number;
}

export const isBehindTarget = (rower: Pick<CoachRower, "shortfallM">): boolean => rower.shortfallM > 0;

export type CoachFlag =
  | { type: "noRecentSession"; days: number | null }
  | { type: "elevatedEffort"; percentAbove: number | null }
  | { type: "likelyMistagged"; logged: TierName | null; likely: TierName | null; spreadSeconds: number };

/** The short chip on a rower card. */
export function flagChipText(flag: CoachFlag): string {
  switch (flag.type) {
    case "noRecentSession":
      return flag.days !== null ? `No session in ${flag.days} days` : `No session in ${historyDays}+ days`;
    case "elevatedEffort":
      return "Elevated recent effort";
    case "likelyMistagged":
      return flag.logged !== null && flag.likely !== null
        ? `Likely mis-tagged: ${flag.likely} logged as ${flag.logged}`
        : "Likely mis-tagged sessions";
  }
}

/** The longer line under the title on one rower's page. */
export function flagDetailText(flag: CoachFlag): string {
  switch (flag.type) {
    case "noRecentSession":
      return flag.days !== null ? `Their last session was ${flag.days} days ago.` : `Nothing logged in the last ${historyDays} days.`;
    case "elevatedEffort":
      return flag.percentAbove !== null
        ? `Effort over the last 7 days is ${flag.percentAbove}% above their 4-week average.`
        : "Recent sessions felt harder than their zones suggest.";
    case "likelyMistagged": {
      const gap = flag.spreadSeconds.toFixed(1);
      return flag.logged !== null && flag.likely !== null
        ? `Their ${flag.logged} sessions were rowed at about ${flag.likely} pace; zones disagree by ${gap}s /500m.`
        : `Their zones disagree by ${gap}s /500m, so some sessions are probably tagged wrongly.`;
    }
  }
}

/** Red chips for a problem with the rower; a neutral chip for a data problem. */
export const flagIsWarning = (flag: CoachFlag): boolean => flag.type !== "likelyMistagged";

export function flagTitle(flag: CoachFlag): string {
  switch (flag.type) {
    case "noRecentSession": return "No recent session";
    case "elevatedEffort": return "Elevated recent effort";
    case "likelyMistagged": return "Likely mis-tagged sessions";
  }
}

/** Whole calendar days from `day` to `asOf`. */
export function daysBetween(day: Date, asOf: Date): number {
  return dayNumber(asOf) - dayNumber(day);
}

/**
 * What a coach should look at (decision 39), in the order they show. `daysSinceSession` is null when there's no
 * session in the last `historyDays` days; `accountAgeDays` keeps a rower who joined last week from being flagged.
 */
export function flags(
  prediction: Prediction | null,
  daysSinceSession: number | null,
  accountAgeDays: number,
  effortChangePercent: number | null,
): CoachFlag[] {
  const result: CoachFlag[] = [];
  if (daysSinceSession !== null) {
    if (daysSinceSession >= noSessionDays) result.push({ type: "noRecentSession", days: daysSinceSession });
  } else if (accountAgeDays >= noSessionDays) {
    result.push({ type: "noRecentSession", days: accountAgeDays <= historyDays ? accountAgeDays : null });
  }
  if (prediction !== null) {
    if (prediction.flags.includes("elevated_recent_effort")) {
      result.push({ type: "elevatedEffort", percentAbove: effortChangePercent });
    }
    if (prediction.flags.includes("tier_disagreement")) {
      const zones = likelyMistag(prediction.diagnostics.twoKEquivalentByTier);
      result.push({
        type: "likelyMistagged",
        logged: zones?.logged ?? null,
        likely: zones?.likely ?? null,
        spreadSeconds: prediction.diagnostics.spreadSeconds,
      });
    }
  }
  return result;
}

/**
 * Which zone was probably logged wrongly, and what it was really rowed at, from the engine's 2k equivalent per zone.
 * The zone furthest from the others' median is the odd one out; its true zone is the one whose offset explains the
 * gap. Needs three zones, so there's a majority to disagree with; null otherwise.
 */
export function likelyMistag(twoKByTier: Record<string, number>): { logged: TierName; likely: TierName } | null {
  const entries = Object.entries(twoKByTier).filter((e): e is [TierName, number] => isTierName(e[0]));
  if (entries.length < 3) return null;
  let odd: { name: TierName; delta: number } | null = null;
  for (const [name, value] of entries) {
    const others = entries.filter((e) => e[0] !== name).map((e) => e[1]).sort((a, b) => a - b);
    const middle = Math.floor(others.length / 2);
    const median = others.length % 2 === 0 ? (others[middle - 1] + others[middle]) / 2 : others[middle];
    const delta = value - median;
    if (Math.abs(delta) > Math.abs(odd?.delta ?? 0)) odd = { name, delta };
  }
  if (odd === null) return null;
  const implied = tierNamed(odd.name).offset + odd.delta;
  let nearest = allTiers[0];
  for (const tier of allTiers) {
    if (Math.abs(tier.offset - implied) < Math.abs(nearest.offset - implied)) nearest = tier;
  }
  return nearest.name === odd.name ? null : { logged: odd.name, likely: nearest.name };
}

// MARK: - Effort

/** One rated session: its day and effort (1-10). */
export interface Rating {
  day: Date;
  rpe: number;
}

const average = (xs: readonly number[]) => sum(xs) / xs.length;

/** The last 7 days' average effort against the last 4 weeks', as a whole percentage; null without a rating in the
 *  last 7 days and two in the 4 weeks. */
export function effortChangePercent(ratings: readonly Rating[], asOf: Date): number | null {
  const recent = ratings.filter((r) => daysBetween(r.day, asOf) < 7);
  const month = ratings.filter((r) => daysBetween(r.day, asOf) < 28);
  if (recent.length === 0 || month.length < 2) return null;
  const monthAverage = average(month.map((r) => r.rpe));
  if (!(monthAverage > 0)) return null;
  return roundHalfAway((average(recent.map((r) => r.rpe)) / monthAverage - 1) * 100);
}

/** The first days of the last `weeks` weeks, oldest first, ending with this week's. */
export function weekStarts(weeks: number, asOf: Date, startsOn: WeekStart): Date[] {
  const current = weekStart(asOf, startsOn);
  return Array.from({ length: weeks }, (_, i) => addDays(current, -7 * (weeks - 1 - i)));
}

/** Average effort per session for each of the last `weeks` weeks, oldest first (null for a week with no ratings). */
export function weeklyEffort(ratings: readonly Rating[], asOf: Date, startsOn: WeekStart, weeks = 8): (number | null)[] {
  return weekStarts(weeks, asOf, startsOn).map((start) => {
    const week = ratings.filter((r) => weekStart(r.day, startsOn).getTime() === start.getTime());
    return week.length === 0 ? null : average(week.map((r) => r.rpe));
  });
}

/** Average effort per session over the last `days` days. */
export function averageEffort(ratings: readonly Rating[], days: number, asOf: Date): number | null {
  const window = ratings.filter((r) => daysBetween(r.day, asOf) < days);
  return window.length === 0 ? null : average(window.map((r) => r.rpe));
}

// MARK: - Volume and zones

/** Metres per week for the last `weeks` weeks, oldest first. */
export function weeklyMetres(
  days: readonly { day: Date; metres: number }[], asOf: Date, startsOn: WeekStart, weeks = 8,
): number[] {
  const starts = weekStarts(weeks, asOf, startsOn).map((d) => d.getTime());
  const totals = starts.map(() => 0);
  for (const entry of days) {
    const index = starts.indexOf(weekStart(entry.day, startsOn).getTime());
    if (index >= 0) totals[index] += entry.metres;
  }
  return totals;
}

/** Each zone's share of the metres, easiest first (UT2 ... AN), as fractions adding to 1; empty with no zoned metres. */
export function zoneMix(metresByZone: Partial<Record<TierName, number>>): { zone: TierName; share: number }[] {
  const total = sum(Object.values(metresByZone).map((m) => m ?? 0));
  if (!(total > 0)) return [];
  return [...allTiers].reverse().map((tier) => ({ zone: tier.name, share: (metresByZone[tier.name] ?? 0) / total }));
}

// MARK: - Athlete

/** Whole years old on `asOf`. */
export function age(birthDate: Date, asOf: Date): number {
  const before =
    asOf.getMonth() < birthDate.getMonth() || (asOf.getMonth() === birthDate.getMonth() && asOf.getDate() < birthDate.getDate());
  return asOf.getFullYear() - birthDate.getFullYear() - (before ? 1 : 0);
}

/** Concept2's power for an average split: 2.80 / (seconds per metre)^3. */
export function watts(splitMs: number): number | null {
  if (!(splitMs > 0)) return null;
  const secondsPerMetre = splitMs / 1000 / 500;
  return 2.8 / (secondsPerMetre * secondsPerMetre * secondsPerMetre);
}

// MARK: - Squads

/** "12 rowers · Joe Fenwick, Marcus Reilly, Nina Bergstrom and 9 more": up to three names, alphabetical, then how many more. */
export function squadSummary(memberNames: readonly string[]): string {
  const count = memberNames.length;
  const head = `${count} rower${count === 1 ? "" : "s"}`;
  if (count === 0) return head;
  const shown = [...memberNames].sort(byName).slice(0, count > 3 ? 3 : count);
  let names = shown.join(", ");
  if (count > 3) names += ` and ${count - 3} more`;
  else if (count > 1) names = `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
  return `${head} · ${names}`;
}

// MARK: - The list

/** Only the rowers in `squad`; everyone when null. */
export function filtered(rowers: readonly CoachRower[], squad: string | null): CoachRower[] {
  return squad === null ? [...rowers] : rowers.filter((r) => r.squadIds.includes(squad));
}

/** How far through their weekly target they are, 0 upwards. */
export const targetShare = (r: Pick<CoachRower, "weekMetres" | "weeklyTargetM">): number =>
  r.weeklyTargetM > 0 ? r.weekMetres / r.weeklyTargetM : 0;

/** Their 2k for ranking best to worst: the PB, else the Pace Engine's predicted time. */
export function twoKMs(r: Pick<CoachRower, "twoKBestMs" | "prediction">): number | null {
  if (r.twoKBestMs !== null) return r.twoKBestMs;
  const seconds = r.prediction?.predictedTotalTimeSeconds;
  return seconds === null || seconds === undefined ? null : roundHalfAway(seconds * 1000);
}

/** Each rower's attendance at set workouts from `since` to `today` (both "YYYY-MM-DD", decision 62): a workout counts
 *  once its day is over, or on its day once they've posted for it. `posted` is who posted for each workout. */
export function attendance(
  workouts: readonly Pick<CoachWorkout, "id" | "workoutDate">[],
  audiences: ReadonlyMap<string, ReadonlySet<string>>,
  posted: ReadonlyMap<string, ReadonlySet<string>>,
  since: string,
  today: string,
): Map<string, WorkoutAttendance> {
  const result = new Map<string, WorkoutAttendance>();
  for (const workout of workouts) {
    if (workout.workoutDate < since || workout.workoutDate > today) continue;
    const isOver = workout.workoutDate < today;
    const done = posted.get(workout.id);
    for (const rower of audiences.get(workout.id) ?? []) {
      const attended = done?.has(rower) ?? false;
      if (!attended && !isOver) continue;
      const entry = result.get(rower) ?? { attended: 0, set: 0 };
      entry.set += 1;
      if (attended) entry.attended += 1;
      result.set(rower, entry);
    }
  }
  return result;
}

/** The practices that count for attendance: not cancelled and already started (CoachingViewModel.loadAttendance). */
export const startedPractices = <P extends { cancelled: boolean; startsAt: Date }>(practices: readonly P[], now: Date): P[] =>
  practices.filter((p) => !p.cancelled && p.startsAt <= now);

/**
 * One rower-by-rower count of attendance over `since`..`today` ("YYYY-MM-DD"), the single rule behind a rower's page
 * and Compare: set workouts as `attendance` counts them, plus each register mark of a started, uncancelled practice as
 * one more set (Present and Late attended, Excused left out). Only the window differs between callers.
 */
export function attendanceOver(input: {
  workouts: readonly Pick<CoachWorkout, "id" | "workoutDate">[];
  audiences: ReadonlyMap<string, ReadonlySet<string>>;
  posted: ReadonlyMap<string, ReadonlySet<string>>;
  practices: readonly { id: string; cancelled: boolean; startsAt: Date }[];
  marks: readonly Pick<AttendanceMark, "practiceId" | "userId" | "mark">[];
  since: string;
  today: string;
  now: Date;
}): Map<string, WorkoutAttendance> {
  const fromWorkouts = attendance(input.workouts, input.audiences, input.posted, input.since, input.today);
  const ids = new Set(startedPractices(input.practices, input.now).map((p) => p.id));
  const total = addingPractices(input.marks.filter((m) => ids.has(m.practiceId)), Object.fromEntries(fromWorkouts));
  return new Map(Object.entries(total));
}

/** 0-100, rounded; null with nothing set yet. */
export const attendancePercent = (a: WorkoutAttendance): number | null =>
  a.set > 0 ? roundHalfAway((a.attended / a.set) * 100) : null;

/** "84% attendance", or null with nothing set yet. */
export function attendanceText(a: WorkoutAttendance): string | null {
  const percent = attendancePercent(a);
  return percent === null ? null : `${percent}% attendance`;
}

/** Everyone's together, for the list's summary figure. */
export const totalAttendance = (items: Iterable<WorkoutAttendance>): WorkoutAttendance => {
  let attended = 0, set = 0;
  for (const i of items) { attended += i.attended; set += i.set; }
  return { attended, set };
};

// MARK: - Sorts

export type RosterSort = "behindTarget" | "onTarget" | "bestFirst" | "worstFirst" | "attendance" | "notLogged" | "name";

/** In the order the filters sheet shows them. */
export const ROSTER_SORTS: readonly RosterSort[] = ["behindTarget", "onTarget", "bestFirst", "worstFirst", "attendance", "notLogged", "name"];

export const SORT_LABELS: Record<RosterSort, string> = {
  behindTarget: "Behind target",
  onTarget: "On target",
  bestFirst: "Best to worst",
  worstFirst: "Worst to best",
  attendance: "Attendance",
  notLogged: "Not logged",
  name: "Name",
};

/** The line under each choice on the filters sheet. */
export const SORT_DETAILS: Record<RosterSort, string> = {
  behindTarget: "Furthest behind this week\u2019s target first",
  onTarget: "On track first, furthest through their target first",
  bestFirst: "Fastest 2k first: PB, or predicted without one",
  worstFirst: "Slowest 2k first: PB, or predicted without one",
  attendance: "Most workouts and practices attended first",
  notLogged: "Longest since their last session first",
  name: "A to Z",
};

/** The rowers in `sort`'s order, name breaking every tie. Rowers without data (no 2k, no attendance) go last. */
export function sorted(
  rowers: readonly CoachRower[], sort: RosterSort, attendanceById: ReadonlyMap<string, WorkoutAttendance> = new Map(),
): CoachRower[] {
  /** The sort's own comparison: negative puts `a` first, 0 falls through to the name. */
  const compare = (a: CoachRower, b: CoachRower): number => {
    switch (sort) {
      case "behindTarget":
        return b.shortfallM - a.shortfallM;
      case "onTarget":
        if (a.shortfallM !== b.shortfallM) return a.shortfallM - b.shortfallM;
        return targetShare(b) - targetShare(a);
      case "bestFirst":
      case "worstFirst": {
        const x = twoKMs(a), y = twoKMs(b);
        if (x !== null && y !== null) return sort === "bestFirst" ? x - y : y - x;
        return x !== null ? -1 : y !== null ? 1 : 0;
      }
      case "attendance": {
        const x = attendancePercentOf(attendanceById.get(a.id)), y = attendancePercentOf(attendanceById.get(b.id));
        if (x !== null && y !== null) return y - x;
        return x !== null ? -1 : y !== null ? 1 : 0;
      }
      case "notLogged": {
        // Nothing in the window reads as the longest gap of all.
        const x = a.daysSinceSession ?? Infinity, y = b.daysSinceSession ?? Infinity;
        return x === y ? 0 : y > x ? 1 : -1;
      }
      case "name":
        return 0;
    }
  };
  return [...rowers].sort((a, b) => compare(a, b) || byName(a.displayName, b.displayName));
}

const attendancePercentOf = (a: WorkoutAttendance | undefined): number | null => (a ? attendancePercent(a) : null);

// MARK: - Who may be ranked, who may make coaches

/** `ids` without coach-only accounts: the viewer included when they're one (SocialScope.ranked). */
export function ranked(ids: readonly string[], nonRowerIds: ReadonlySet<string>, viewerId: string, viewerIsRower: boolean): string[] {
  return ids.filter((id) => !nonRowerIds.has(id) && (id !== viewerId || viewerIsRower));
}

/** Make someone a coach, or stop: owners and co-owners only (ClubRole.canMakeCoach, mirrors `set_club_coach`). */
export const canMakeCoach = (role: ClubRole): boolean => role === "owner" || role === "co_owner";

// MARK: - Words (CoachRowerText)

/** "Novices · Coach"; their level when they're in no squad. */
export function rowerSubtitle(rower: Pick<CoachRower, "squadNames" | "category" | "isCoach">): string {
  const parts = rower.squadNames.length === 0
    ? [rower.category.charAt(0).toUpperCase() + rower.category.slice(1)]
    : [...rower.squadNames];
  if (rower.isCoach) parts.push("Coach");
  return parts.join(" · ");
}

/** Kilometres: "22.0", or "45" without decimals when whole. */
export function km(metres: number, decimals = true): string {
  if (decimals) return (metres / 1000).toFixed(1);
  return metres % 1000 === 0 ? String(metres / 1000) : (metres / 1000).toFixed(1);
}

/** PredictionText: the engine's 2k time and its likely range: "7:20 ±9s", or a dash with none. */
export function predictionText(prediction: Prediction | null): string {
  const time = predictedTime(prediction);
  if (time === null) return "\u2014";
  const spread = predictionRange(prediction);
  return spread === null ? time : `${time} ${spread}`;
}

/** The predicted time to the second: "7:20". */
export function predictedTime(prediction: Prediction | null): string | null {
  const seconds = prediction?.predictedTotalTimeSeconds;
  if (seconds === null || seconds === undefined) return null;
  const whole = Math.round(seconds);
  const hours = Math.floor(whole / 3600), minutes = Math.floor((whole % 3600) / 60), rest = whole % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

/** "±9s": the engine's range over the whole piece, to the second (at least 1). */
export function predictionRange(prediction: Prediction | null): string | null {
  const seconds = prediction?.predictedTotalTimeRangeSeconds;
  if (seconds === null || seconds === undefined) return null;
  return `\u00b1${Math.max(1, Math.round(seconds))}s`;
}

/** Milliseconds as the monitor shows them: "7:05.2" under an hour, "1:02:03" beyond (formattedDurationMs). */
export function durationMsText(ms: number): string {
  const deciseconds = Math.floor(ms / 100);
  const tenth = deciseconds % 10;
  const totalSeconds = Math.floor(deciseconds / 10);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}.${tenth}`;
}

/** "3 sessions", "1 session". */
export const sessionsText = (count: number): string => `${count} session${count === 1 ? "" : "s"}`;

/** A bodyweight chip ("74.0 kg"); null when the database gave none (a junior without their guardian's agreement,
 *  decision 107): the iPhone shows no chip then, never 0 kg. */
export const weightChipText = (weightKg: number | null): string | null => (weightKg === null ? null : `${weightKg.toFixed(1)} kg`);
