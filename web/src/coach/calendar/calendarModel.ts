// What the coach's Calendar shows from a loaded month: the view-model functions of CoachCalendarViewModel.swift as
// plain functions of `MonthData` (the chosen day and "today" are handed in). The rules themselves are in `../rules`.
import {
  addDays, counts as practiceCounts, dayLabel, dayText, eventCounts, eventCovers, time, weekdayShort, weekStart,
} from "../rules/calendarRules";
import type { Counts } from "../rules/calendarRules";
import type { ClubEvent, CoachWorkout, Practice, RowerDayChipModel, WaterSession } from "../rules/calendarTypes";
import { sessions as waterPlannedFor, standalone, workoutsInside, workoutStart } from "../rules/practiceFold";
import { icon, orderedChips } from "../rules/rowerCalendarRules";
import type { CalendarEvent, MonthData, NextWeekData } from "./calendarTypes";
import { startOfDay } from "../rules/dates";

const sameDay = (a: Date, b: Date) => dayText(a) === dayText(b);

export const practicesOn = (m: MonthData, day: Date): Practice[] => m.practices.filter((p) => sameDay(p.startsAt, day));

export const workoutsOn = (m: MonthData, day: Date): CoachWorkout[] => m.workouts.filter((w) => w.workoutDate === dayText(day));

/** The day's water sessions that stand on their own: those planned for an open practice are drawn inside it (decision 123). */
export const waterSessionsOn = (m: MonthData, day: Date): WaterSession[] =>
  standalone(m.waterSessions, m.practices).filter((w) => sameDay(w.startsAt, day));

/** The boats planned for `practice`, shown inside its card. */
export const waterIn = (m: MonthData, practice: Practice): WaterSession[] => waterPlannedFor(practice, m.waterSessions);

/** The erg sessions shown inside `practice`'s card: the one that is its plan (decision 130), and any on their own set
 * inside its time. */
export const workoutsIn = (m: MonthData, practice: Practice): CoachWorkout[] =>
  practice.cancelled ? [] : [
    ...m.workouts.filter((w) => w.practiceId === practice.id),
    ...workoutsInside(practice, m.workouts.filter((w) => !w.practiceId)),
  ];

/** Whether `practice`'s card holds boats or land sessions. */
export const hasInside = (m: MonthData, practice: Practice): boolean =>
  waterIn(m, practice).length > 0 || workoutsIn(m, practice).length > 0;

/** The day's land sessions that aren't inside one of its open practices. */
export function otherWorkoutsOn(m: MonthData, day: Date): CoachWorkout[] {
  const inside = new Set(practicesOn(m, day).flatMap((p) => workoutsIn(m, p)).map((w) => w.id));
  return workoutsOn(m, day).filter((w) => !inside.has(w.id));
}

export const eventsOn = (m: MonthData, day: Date): CalendarEvent[] => m.events.filter((e) => eventCovers(e, dayText(day)));

export const countsFor = (m: MonthData, practice: Practice): Counts =>
  practiceCounts(m.practiceAudiences[practice.id] ?? new Set(), m.responses[practice.id] ?? []);

/** "Can race · can't · no answer" for an event. */
export const eventCountsFor = (m: MonthData, event: ClubEvent): Counts =>
  eventCounts(m.eventAudiences[event.id] ?? new Set(), m.eventResponses[event.id] ?? []);

/** "4 boats crewed · 12 rowers · sent", "· 1 of 4 sent", "· not sent", or "No boats yet". */
export function boatsLine(m: MonthData, session: Pick<WaterSession, "id">): string {
  const boats = m.waterBoats[session.id];
  if (!boats || boats.boats === 0) return "No boats yet";
  const state = boats.sent === boats.boats ? "published" : boats.sent === 0 ? "not published" : `${boats.sent} of ${boats.boats} published`;
  return `${boats.boats} boat${boats.boats === 1 ? "" : "s"} crewed · ${boats.rowers} rower${boats.rowers === 1 ? "" : "s"} · ${state}`;
}

/** "Whole club", or the squads' names. */
export const squadText = (m: MonthData, practice: Pick<Practice, "squadIds">): string => squadNames(m, practice.squadIds);

/** "Whole club" for no squads, else their names in order. */
export function squadNames(m: Pick<MonthData, "squadNames">, squadIds: readonly string[]): string {
  if (squadIds.length === 0) return "Whole club";
  const names = squadIds.map((id) => m.squadNames[id]).filter((n): n is string => !!n).sort((a, b) => a.localeCompare(b));
  return names.length === 0 ? "Squads" : names.join(", ");
}

/** The day's chips: races and events first (with how many can race, when it asks), then the practices by start time with
 * how many said Available, land sessions on their own and water sessions. Cancelled practices aren't shown, and boats or
 * land sessions inside a practice never add a chip of their own (decision 123). */
export function chipsOn(m: MonthData, day: Date): RowerDayChipModel[] {
  const races: RowerDayChipModel[] = eventsOn(m, day).map((e) => ({
    time: null,
    kind: e.kind === "race" ? { type: "race" } : { type: "session", icon: "calendar" },
    mark: e.asksAvailability ? { type: "availableCount", count: eventCountsFor(m, e).available } : { type: "none" },
  }));
  const timed: [Date, RowerDayChipModel][] = practicesOn(m, day).filter((p) => !p.cancelled).map((p) => [
    p.startsAt,
    { time: time(p.startsAt), kind: { type: "session", icon: icon(p) }, mark: { type: "availableCount", count: countsFor(m, p).available } },
  ]);
  for (const w of otherWorkoutsOn(m, day)) {
    const start = workoutStart(w);
    timed.push([start ?? day, { time: start ? time(start) : null, kind: { type: "session", icon: "stopwatch" }, mark: { type: "none" } }]);
  }
  for (const s of waterSessionsOn(m, day)) {
    timed.push([s.startsAt, { time: time(s.startsAt), kind: { type: "session", icon: "water" }, mark: { type: "none" } }]);
  }
  return orderedChips(races, timed);
}

/** The chosen day, and the next one when the chosen day is today (as the iPhone shows). */
export function shownDays(selected: Date, today: Date): Date[] {
  const day = startOfDay(selected);
  return sameDay(day, today) ? [day, addDays(day, 1)] : [day];
}

/** "Today · Fri 16 Oct", "Tomorrow · Sat 17 Oct", or "Mon 19 Oct". */
export function heading(day: Date, today: Date): string {
  const label = dayLabel(day);
  if (sameDay(day, today)) return `Today · ${label}`;
  if (sameDay(day, addDays(today, 1))) return `Tomorrow · ${label}`;
  return label;
}

/** Races and events from today on (the "coming up" list): the first three. */
export const upcomingEvents = (m: MonthData, today: Date): CalendarEvent[] =>
  m.events.filter((e) => e.lastDay >= dayText(today)).slice(0, 3);

/** Whether the open week is not this week (the month's "Today" button shows). */
export const isAwayFromToday = (selected: Date, today: Date, startsOn: MonthData["weekStartsOn"]): boolean =>
  weekStart(selected, startsOn).getTime() !== weekStart(today, startsOn).getTime();

/** "21 of 27 rowers have answered every session. Tue 06:30 Water: 11 available." — or null with nothing next week. */
export function nextWeekSummary(next: NextWeekData): string | null {
  const open = next.practices.filter((p) => !p.cancelled);
  if (open.length === 0) return null;
  const everyone = new Set<string>();
  // Answered means every session asked about, as on the home and Who's available (decision 129).
  const missing = new Set<string>();
  for (const p of open) {
    const said = new Set((next.responses[p.id] ?? []).filter((r) => r.answer !== null).map((r) => r.userId));
    for (const u of next.audiences[p.id] ?? []) {
      everyone.add(u);
      if (!said.has(u)) missing.add(u);
    }
  }
  const available = (p: Practice) => practiceCounts(next.audiences[p.id] ?? new Set(), next.responses[p.id] ?? []).available;
  const lowest = open.reduce((best, p) => (available(p) < available(best) ? p : best));
  const day = weekdayShort(lowest.startsAt);
  const when = `${day.charAt(0)}${day.slice(1).toLowerCase()} ${time(lowest.startsAt)}`;
  return `${everyone.size - missing.size} of ${everyone.size} rower${everyone.size === 1 ? "" : "s"} have answered every session. ${when} ${lowest.title ?? "Session"}: ${available(lowest)} available.`;
}
