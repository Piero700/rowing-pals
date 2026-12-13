// Builders shared by the rules' tests (the Swift tests' private `practice(...)`, `date(...)` helpers).
import type { ClubEvent, CoachWorkout, Practice, WaterSession } from "./calendarTypes";

let counter = 0;
export const uuid = () => `id-${++counter}`;

/** A local date (the tests run with TZ=Europe/London, as the Swift tests' calendar). */
export const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
export const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);

export function practice(startsAt: Date, o: Partial<Practice> & { minutes?: number; series?: boolean } = {}): Practice {
  const { minutes = 90, series = false, ...rest } = o;
  return {
    id: uuid(), clubId: uuid(), seriesId: series ? uuid() : null, startsAt, endsAt: plus(startsAt, minutes),
    title: "Water", place: "Boathouse", remind: true, cancelled: false, createdBy: null, squadIds: [],
    kind: "practice", plan: [], rounds: 1, ...rest,
  };
}

export function water(startsAt: Date, o: Partial<WaterSession> = {}): WaterSession {
  return {
    id: uuid(), clubId: uuid(), practiceId: null, eventId: null, title: "Water", startsAt,
    endsAt: plus(startsAt, 120), meetAt: null, plan: null, createdBy: null, ...o,
  };
}

export function workout(startTime: string | null, workoutDate = "2026-12-16"): CoachWorkout {
  return { id: uuid(), clubId: uuid(), title: "Steady", workoutDate, startTime };
}

export function event(firstDay: string, lastDay?: string): ClubEvent {
  return { id: uuid(), clubId: uuid(), kind: "race", name: "Head", firstDay, lastDay: lastDay ?? firstDay };
}
