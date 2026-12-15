// Moving a session to another day (decision 133): what can move, where to, and what the question says first.
import { addDays, dayLabel, dayText, parseDay } from "../../rules/calendarRules";
import { workoutStart } from "../../rules/practiceFold";
import { countText } from "../../shared/display";
import { countsFor, waterIn } from "../calendarModel";
import type { MonthData } from "../calendarTypes";

export interface MoveTarget {
  id: string;
  /** A workout is an erg session that doesn't ask rowers. */
  kind: "practice" | "workout";
  title: string;
  /** Local midnight of the day it is on now. */
  day: Date;
  /** Its time; null for an erg session with no set time. */
  start: Date | null;
  seriesId: string | null;
  /** How many have answered. */
  answered: number;
  publishedBoats: number;
  /** How many it is for. */
  rowers: number;
}

const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** The session with this id if it can move: not cancelled, started, with a register, or a race, event or boats alone. */
export function moveTarget(id: string, data: MonthData, now: Date, marked: ReadonlySet<string> | null = null): MoveTarget | null {
  const p = data.practices.find((x) => x.id === id);
  if (p) {
    if (p.cancelled || p.startsAt <= now || marked?.has(p.id)) return null;
    const counts = countsFor(data, p);
    return {
      id, kind: "practice", title: p.title ?? "Session", day: dayOf(p.startsAt), start: p.startsAt, seriesId: p.seriesId,
      answered: counts.available + counts.cant, rowers: counts.available + counts.cant + counts.noAnswer,
      publishedBoats: waterIn(data, p).reduce((n, w) => n + (data.waterBoats[w.id]?.sent ?? 0), 0),
    };
  }
  const w = data.workouts.find((x) => x.id === id);
  const day = w && parseDay(w.workoutDate);
  // One that asks rowers moves as its session.
  if (!w || !day || w.practiceId) return null;
  const start = workoutStart(w);
  if ((start ?? addDays(day, 1)) <= now) return null;
  return { id, kind: "workout", title: w.title, day, start, seriesId: null, answered: 0, publishedBoats: 0, rowers: 0 };
}

/** Why it can't go to `day`, or null when it can. */
export function moveProblem(t: Pick<MoveTarget, "day" | "start">, day: Date, now: Date): string | null {
  if (dayText(day) === dayText(t.day)) return "Choose another day.";
  const at = t.start ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), t.start.getHours(), t.start.getMinutes()) : addDays(day, 1);
  return at <= now ? "That time has passed. Choose a later day." : null;
}

/** "Move to Thu 17 Dec?", or the session's name while no other day is chosen. */
export const moveHeading = (t: Pick<MoveTarget, "day" | "title">, day: Date): string =>
  dayText(day) === dayText(t.day) ? `Move ${t.title}` : `Move to ${dayLabel(day)}?`;

/** What moving it does, a sentence each. */
export function moveEffects(t: Pick<MoveTarget, "kind" | "answered" | "publishedBoats">): string[] {
  if (t.kind === "workout") return ["The time stays the same.", "No one is notified."];
  return [
    t.answered === 0 ? "Nobody has answered yet." : `${countText(t.answered, "rower")} ${t.answered === 1 ? "has" : "have"} answered. They’ll be asked again.`,
    ...(t.publishedBoats > 0 ? [`${countText(t.publishedBoats, "boat")} ${t.publishedBoats === 1 ? "is" : "are"} published. The crews stay as they are, so check them once rowers have answered.`] : []),
    "The time stays the same.",
  ];
}
