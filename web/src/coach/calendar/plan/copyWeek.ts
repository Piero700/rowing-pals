// Copy last week (decision 133): which sessions of the week before can be copied, and which start ticked.
import { addDays, dayText, parseDay } from "../../rules/calendarRules";
import type { CoachWorkout, Practice } from "../../rules/calendarTypes";
import { workoutStart } from "../../rules/practiceFold";
import { squadNames } from "../calendarModel";
import type { MonthData } from "../calendarTypes";
import { lookOf, workoutSquads, type AgendaSession } from "../v2/weekAgenda";

export interface CopyRow {
  id: string;
  kind: "practice" | "workout";
  look: AgendaSession["look"];
  title: string;
  /** Local midnight of the day it goes to, and its time there; null for an erg session with no set time. */
  day: Date;
  start: Date | null;
  squads: string;
  /** Whether it starts ticked. */
  ticked: boolean;
  /** Why it isn't ticked, or can't be; null when there is nothing to say. */
  note: string | null;
  /** It can't be copied at all. */
  blocked: boolean;
}

const WEEK = 7;
/** The same time of day a week later, across a clock change too. */
const weekLater = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + WEEK, d.getHours(), d.getMinutes());
const same = (a: string | null, b: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

/** Every session of the week before `week` (its first day), soonest first. `before` holds that week and `target` the one
 * on show. Races, events and cancelled sessions aren't copied. */
export function copyRows(week: Date, before: MonthData, target: MonthData, now: Date): CopyRow[] {
  const from = addDays(week, -WEEK);
  const inWeek = (d: Date) => d >= from && d < week;

  const practice = (p: Practice): CopyRow => {
    const start = weekLater(p.startsAt);
    const there = target.practices.filter((x) => x.startsAt.getTime() === start.getTime() && same(x.title, p.title));
    const test = before.workouts.some((w) => w.practiceId === p.id && w.testKey);
    return row({
      id: p.id, kind: "practice", look: lookOf(p), title: p.title ?? "Session", day: addDays(dayOf(p.startsAt), WEEK), start,
      squads: squadNames(before, p.squadIds),
    }, start, there.some((x) => !x.cancelled) ? "there" : there.length > 0 ? "cancelled" : test ? "test" : null);
  };
  const workout = (w: CoachWorkout, on: Date): CopyRow => {
    const at = workoutStart(w);
    const start = at && weekLater(at);
    const day = addDays(on, WEEK);
    const there = target.workouts.some((x) => x.workoutDate === dayText(day) && (x.startTime ?? "").slice(0, 5) === (w.startTime ?? "").slice(0, 5) && same(x.title, w.title));
    return row({ id: w.id, kind: "workout", look: "erg", title: w.title, day, start, squads: workoutSquads(before, w) },
      start ?? addDays(day, 1), there ? "there" : w.testKey ? "test" : null);
  };
  /** `until` is when it stops being copyable: its new start, or the end of the day with no set time. */
  function row(r: Pick<CopyRow, "id" | "kind" | "look" | "title" | "day" | "start" | "squads">, until: Date, why: "there" | "cancelled" | "test" | null): CopyRow {
    const blocked = until <= now;
    const note = blocked ? "That time has passed" : why === "there" ? "Already in this week" : why === "cancelled" ? "Cancelled in this week" : why === "test" ? "Test day" : null;
    return { ...r, blocked, note, ticked: !blocked && why === null };
  }

  const rows = [
    ...before.practices.filter((p) => !p.cancelled && inWeek(p.startsAt)).map(practice),
    // One that asks rowers goes with its session.
    ...before.workouts.flatMap((w) => {
      const on = parseDay(w.workoutDate);
      return w.practiceId || !on || !inWeek(on) ? [] : [workout(w, on)];
    }),
  ];
  const at = (r: CopyRow) => (r.start ?? r.day).getTime();
  return rows.sort((a, b) => at(a) - at(b) || a.title.localeCompare(b.title));
}

const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** How many outings of that week have boats but ask nobody (older ones, made as boats alone): they can't be copied. */
export const uncopiedOutings = (week: Date, before: MonthData): number =>
  before.waterSessions.filter((w) => !w.practiceId && !w.eventId && w.startsAt >= addDays(week, -WEEK) && w.startsAt < week).length;
