// The coach's week as an agenda (decision 125): seven days, each session one row with who is coming, by group.
import { addDays, dayText } from "../../rules/calendarRules";
import { kindHasPlan, type ClubMember, type CoachWorkout, type Practice, type WaterSession } from "../../rules/calendarTypes";
import { startOfDay } from "../../rules/dates";
import { rowerGroupOf, ROWER_GROUPS, type RowerGroup } from "../../rules/rowerGroup";
import { icon } from "../../rules/rowerCalendarRules";
import { workoutStart } from "../../rules/practiceFold";
import { registerDue } from "../registerModel";
import { eventsOn, otherWorkoutsOn, practicesOn, squadNames, waterIn, waterSessionsOn, workoutsIn, countsFor, eventCountsFor } from "../calendarModel";
import type { CalendarEvent, MonthData } from "../calendarTypes";
import { LOOK } from "./sessionLook";

export interface AgendaSession {
  id: string;
  kind: "practice" | "land" | "water" | "event";
  /** What it is, for its icon and name: as the iPhone's Calendar draws it. */
  look: "session" | "gym" | "erg" | "outing" | "race" | "event";
  start: Date | null;
  title: string;
  coming: number;
  cant: number;
  noAnswer: number;
  groups: Record<RowerGroup, number>;
  /** "Whole club", the squads it's for or "3 rowers"; null when it isn't for anyone in particular (a lone outing). */
  squads: string | null;
  /** How many it asks: those coming, not coming and not answered. */
  audience: number;
  /** The one thing to know about it now, or null. */
  state: CardState | null;
  /** A safety job still open on it, from Needs doing (decision 137): "No launch driver", "2 with no swim test". */
  warning?: string;
  boats: string[];
  cancelled: boolean;
  /** Whether anyone was asked: counts show only then (a land or water session, or an event that doesn't ask, has none). */
  asksAvailability: boolean;
}

/** A card's state: "todo" has something left for the coach, "done" has not, "note" is neither. */
export interface CardState {
  text: string;
  tone: "todo" | "done" | "note";
}

/** What the states need besides the month: the moment, and the practices with a mark (null while that isn't known). */
export interface AgendaContext {
  now: Date;
  marked: ReadonlySet<string> | null;
}

export interface AgendaDay {
  day: Date;
  isToday: boolean;
  sessions: AgendaSession[];
}

const PRACTICE_LOOK = { dumbbell: "gym", water: "outing", stopwatch: "session" } as const;

const noGroups = (): Record<RowerGroup, number> => Object.fromEntries(ROWER_GROUPS.map((g) => [g, 0])) as Record<RowerGroup, number>;

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** What a session is: the database's outing or erg when it has one, else as the iPhone works it out from the title. */
export const lookOf = (p: Pick<Practice, "kind" | "title" | "activity">): AgendaSession["look"] =>
  kindHasPlan(p.kind) ? "gym" : p.activity === "water" ? "outing" : p.activity === "erg" ? "erg" : PRACTICE_LOOK[icon(p)];

/** "No boats", "1 of 2 boats published" or "Boats published", over all of a session's outings. */
function boatsState(data: MonthData, outings: readonly Pick<WaterSession, "id">[]): CardState {
  let boats = 0;
  let sent = 0;
  for (const w of outings) {
    boats += data.waterBoats[w.id]?.boats ?? 0;
    sent += data.waterBoats[w.id]?.sent ?? 0;
  }
  if (boats === 0) return { text: "No boats", tone: "todo" };
  return sent === boats ? { text: "Boats published", tone: "done" } : { text: `${sent} of ${boats} boat${boats === 1 ? "" : "s"} published`, tone: "todo" };
}

const PLAN_SET: CardState = { text: "Plan set", tone: "done" };

/** Once a register is taken, or could have been (two hours after the end), it is the state; before that its boats or plan. */
function practiceState(data: MonthData, p: Practice, context: AgendaContext): CardState | null {
  if (p.cancelled) return null;
  if (context.marked?.has(p.id)) return { text: "Register taken", tone: "done" };
  if (registerDue(p, context.now)) {
    return context.marked === null ? null : { text: "Register not taken", tone: "todo" };
  }
  const outings = waterIn(data, p);
  if (lookOf(p) === "outing" || outings.length > 0) return boatsState(data, outings);
  return p.plan.length > 0 || workoutsIn(data, p).length > 0 ? PLAN_SET : null;
}

const eventState = (e: CalendarEvent, now: Date): CardState | null =>
  e.asksAvailability && e.lastDay >= dayText(now) ? { text: e.kind === "race" ? "Asks who can race" : "Asks who can come", tone: "note" } : null;

/** "Whole club", the squads, or "3 rowers". */
export const workoutSquads = (data: MonthData, w: CoachWorkout): string =>
  w.audience === "rowers" ? `${w.rowerIds?.length ?? 0} rower${w.rowerIds?.length === 1 ? "" : "s"}` : squadNames(data, w.audience === "squads" ? w.squadIds ?? [] : []);

/** The sessions of one day, in time order (races and events, which have no time, first). `members` give each answer its
 * group; an answer from someone not among them counts as Not set. */
export function sessionsOnDay(day: Date, data: MonthData, members: ClubMember[] = [], context: AgendaContext = { now: new Date(), marked: null }): AgendaSession[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const groupsOf = (users: string[]): Record<RowerGroup, number> => {
    const g = noGroups();
    for (const u of users) {
      const m = byId.get(u);
      g[m ? rowerGroupOf(m) : "notSet"] += 1;
    }
    return g;
  };
  const names = (ids: string[]) => ids.flatMap((id) => data.waterBoatNames?.[id] ?? []);

  const events: AgendaSession[] = eventsOn(data, day).map((e) => {
    const c = e.asksAvailability ? eventCountsFor(data, e) : { available: 0, cant: 0, noAnswer: 0 };
    const audience = data.eventAudiences[e.id] ?? new Set<string>();
    const answered = e.asksAvailability ? (data.eventResponses[e.id] ?? []).filter((r) => r.canCome && audience.has(r.userId)).map((r) => r.userId) : [];
    return {
      id: e.id, kind: "event", look: e.kind, start: null, title: e.name, coming: c.available, cant: c.cant, noAnswer: c.noAnswer,
      groups: groupsOf(answered), squads: squadNames(data, e.squadIds), audience: c.available + c.cant + c.noAnswer, state: eventState(e, context.now),
      boats: [], cancelled: false, asksAvailability: e.asksAvailability,
    };
  });

  const timed: AgendaSession[] = [];
  for (const p of practicesOn(data, day)) {
    const c = p.cancelled ? { available: 0, cant: 0, noAnswer: 0 } : countsFor(data, p);
    const audience = data.practiceAudiences[p.id] ?? new Set<string>();
    const going = p.cancelled ? [] : (data.responses[p.id] ?? []).filter((r) => r.answer === "going" && audience.has(r.userId)).map((r) => r.userId);
    timed.push({
      id: p.id, kind: "practice", look: lookOf(p), start: p.startsAt, title: p.title ?? LOOK[lookOf(p)].name, coming: c.available, cant: c.cant,
      noAnswer: c.noAnswer, groups: groupsOf([...new Set(going)]), squads: squadNames(data, p.squadIds), audience: c.available + c.cant + c.noAnswer,
      state: practiceState(data, p, context), boats: names(waterIn(data, p).map((w) => w.id)), cancelled: p.cancelled, asksAvailability: true,
    });
  }
  for (const w of otherWorkoutsOn(data, day)) {
    timed.push({
      id: w.id, kind: "land", look: "erg", start: workoutStart(w), title: w.title, coming: 0, cant: 0, noAnswer: 0, groups: noGroups(),
      squads: workoutSquads(data, w), audience: 0, state: (w.pieces?.length ?? 0) > 0 ? PLAN_SET : null, boats: [], cancelled: false, asksAvailability: false,
    });
  }
  for (const w of waterSessionsOn(data, day)) {
    timed.push({
      id: w.id, kind: "water", look: "outing", start: w.startsAt, title: w.title, coming: 0, cant: 0, noAnswer: 0, groups: noGroups(),
      squads: null, audience: 0, state: boatsState(data, [w]), boats: names([w.id]), cancelled: false, asksAvailability: false,
    });
  }
  // A land session with no set time sorts to the start of its day.
  const at = (s: AgendaSession) => (s.start ?? day).getTime();
  timed.sort((a, b) => at(a) - at(b));
  return [...events, ...timed];
}

/** Seven days from `from` (the club's week start), each with its sessions. */
export function weekAgenda(from: Date, data: MonthData, today: Date, members: ClubMember[] = [], context?: AgendaContext): AgendaDay[] {
  const start = startOfDay(from);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    return { day, isToday: sameDay(day, today), sessions: sessionsOnDay(day, data, members, context) };
  });
}
