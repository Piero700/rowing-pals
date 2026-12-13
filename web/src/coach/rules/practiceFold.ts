// Port of Core/Services/PracticeFold.swift (decision 123): which water sessions and workouts are drawn
// inside a practice rather than as items of their own. A water session planned from an open practice
// belongs to it; with no practice, or a cancelled one, it stands on its own so it never disappears.

import type { CoachWorkout, Practice, WaterSession } from "./calendarTypes";
import { parseDay } from "./calendarRules";

type PracticeLike = Pick<Practice, "id" | "cancelled">;
type SessionLike = Pick<WaterSession, "practiceId">;

/** The open practice `session` was planned for, if it's among `practices`. */
export function owner<P extends PracticeLike>(session: SessionLike, practices: P[]): P | null {
  if (session.practiceId === null) return null;
  return practices.find((p) => p.id === session.practiceId && !p.cancelled) ?? null;
}

/** The sessions that belong to no open practice in `practices`. */
export function standalone<S extends SessionLike>(sessions: S[], practices: PracticeLike[]): S[] {
  return sessions.filter((s) => owner(s, practices) === null);
}

/** The water sessions planned for `practice`, by start time; none for a cancelled practice. */
export function sessions<S extends SessionLike & Pick<WaterSession, "startsAt">>(practice: PracticeLike, from: S[]): S[] {
  if (practice.cancelled) return [];
  return from.filter((s) => s.practiceId === practice.id).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** Whether `start` falls in `[startsAt, endsAt)` of `practice`. */
export function startsInside(practice: Pick<Practice, "startsAt" | "endsAt">, start: Date): boolean {
  return start >= practice.startsAt && start < practice.endsAt;
}

/** When a workout starts on its day, or null with no set time (WorkoutRules.startDate). */
export function workoutStart(workout: Pick<CoachWorkout, "workoutDate" | "startTime">): Date | null {
  const day = parseDay(workout.workoutDate);
  if (!day || !workout.startTime) return null;
  const parts = workout.startTime.split(":").map((p) => parseInt(p, 10)).filter((n) => !Number.isNaN(n));
  if (parts.length < 2) return null;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), parts[0], parts[1], 0);
}

/** Workouts whose set time falls in `[startsAt, endsAt)` of `practice`. */
export function workoutsInside<W extends Pick<CoachWorkout, "workoutDate" | "startTime">>(
  practice: Pick<Practice, "startsAt" | "endsAt">,
  from: W[],
): W[] {
  return from.filter((w) => {
    const start = workoutStart(w);
    return start !== null && startsInside(practice, start);
  });
}
