import { addDays, canAnswer, dayText, eventCovers, unanswered, weekStart } from "@web/coach/rules/calendarRules";
import type { Practice, PracticeAnswer, RowerDayChipModel } from "@web/coach/rules/calendarTypes";
import { owner, sessions as sessionsOf, workoutsInside, workoutStart } from "@web/coach/rules/practiceFold";
import { icon, mark, orderedChips, seatPhrase } from "@web/coach/rules/rowerCalendarRules";
import { clock } from "@/lib/dates";
import type { Answered, CalendarData, CalendarEvent, SetWorkout, WaterItem } from "./calendarService";

export type Day = { practices: Practice[]; workouts: SetWorkout[]; water: WaterItem[]; events: CalendarEvent[]; count: number };

/** What's on a day. A workout set inside a practice, or boats planned for one, belong to it and aren't listed again. */
export function onDay(data: CalendarData, day: Date): Day {
  const text = dayText(day);
  const practices = data.practices.filter((practice) => dayText(practice.startsAt) === text);
  const inside = new Set(practices.flatMap((practice) => workoutsInside(practice, data.workouts)));
  const workouts = data.workouts.filter((workout) => workout.workoutDate === text && !inside.has(workout));
  const water = data.water.filter((item) => dayText(item.session.startsAt) === text && owner(item.session, data.practices) === null);
  const events = data.events.filter((event) => eventCovers(event, text));
  return { practices, workouts, water, events, count: practices.length + workouts.length + water.length + events.length };
}

export const waterIn = (data: CalendarData, practice: Practice): WaterItem[] => {
  const ids = sessionsOf(practice, data.water.map((item) => item.session)).map((session) => session.id);
  return ids.flatMap((id) => data.water.find((item) => item.session.id === id) ?? []);
};

/** Races and events first, as they last all day, then everything by its start time. */
export function chipsFor(day: Day, answers: Record<string, Answered>, data: CalendarData, date: Date, now: Date): RowerDayChipModel[] {
  const isPast = dayText(date) < dayText(now);
  const races = day.events.map((event): RowerDayChipModel => ({
    time: null, kind: event.kind === "race" ? { type: "race" } : { type: "session", icon: "calendar" },
    mark: event.asksAvailability ? mark(answers[event.id]?.answer ?? null, null, isPast) : { type: "none" },
  }));
  const timed: [Date, RowerDayChipModel][] = [
    ...day.practices.map((practice): [Date, RowerDayChipModel] => [practice.startsAt, {
      time: clock(practice.startsAt), kind: { type: "session", icon: icon(practice) }, mark: mark(answers[practice.id]?.answer ?? null, data.marks[practice.id] ?? null, !canAnswer(practice, now)),
    }]),
    ...day.workouts.map((workout): [Date, RowerDayChipModel] => {
      const start = workoutStart(workout);
      return [start ?? date, { time: start && clock(start), kind: { type: "session", icon: "stopwatch" }, mark: { type: "none" } }];
    }),
    ...day.water.map((item): [Date, RowerDayChipModel] => [item.session.startsAt, { time: clock(item.session.startsAt), kind: { type: "session", icon: "water" }, mark: { type: "none" } }]),
  ];
  return orderedChips(races, timed);
}

/** This week's and next week's sessions still open to an answer: how many there are, how many are answered, and the rest. */
export function stillToAnswer(data: CalendarData, answers: Record<string, Answered>, now: Date): { total: number; answered: number; rest: Practice[] } {
  const start = weekStart(now, data.startsOn);
  const end = addDays(start, 14);
  const open = data.practices.filter((practice) => practice.startsAt >= start && practice.startsAt < end && canAnswer(practice, now));
  const rest = unanswered(open, Object.fromEntries(open.map((practice) => [practice.id, answers[practice.id]?.answer])), now);
  return { total: open.length, answered: open.length - rest.length, rest };
}

/** A note goes with the answer it was given for: a changed answer drops it. */
export const noteFor = (held: Answered | null | undefined, answer: PracticeAnswer): string | null => (held?.answer === answer ? held.reason : null);

/** "You’re at stroke in M1 four"; null when you're not in a boat. */
export const mySeatLine = (item: WaterItem): string | null => (item.mine && item.mySeat !== null ? `${seatPhrase(item.mySeat, item.mine.boatType)} ${item.mine.name}` : null);
export const boatsLine = (count: number): string => (count === 0 ? "No boats yet" : count === 1 ? "1 boat" : `${count} boats`);
/** "Also out: W1 eight, Novice four", for a cox. */
export const othersLine = (item: WaterItem): string | null => (item.others.length ? `${item.mine ? "Also out" : "Out"}: ${item.others.join(", ")}` : null);
