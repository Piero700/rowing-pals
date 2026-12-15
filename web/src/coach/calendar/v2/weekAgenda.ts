// The coach's week as an agenda (decision 125): seven days, each session one row with who is coming, by group.
import { addDays } from "../../rules/calendarRules";
import type { ClubMember } from "../../rules/calendarTypes";
import { startOfDay } from "../../rules/dates";
import { rowerGroupOf, ROWER_GROUPS, type RowerGroup } from "../../rules/rowerGroup";
import { icon } from "../../rules/rowerCalendarRules";
import { workoutStart } from "../../rules/practiceFold";
import { eventsOn, otherWorkoutsOn, practicesOn, waterIn, waterSessionsOn, countsFor, eventCountsFor } from "../calendarModel";
import type { MonthData } from "../calendarTypes";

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
  boats: string[];
  cancelled: boolean;
  /** Whether anyone was asked: counts show only then (a land or water session, or an event that doesn't ask, has none). */
  asksAvailability: boolean;
}

export interface AgendaDay {
  day: Date;
  isToday: boolean;
  sessions: AgendaSession[];
}

const PRACTICE_LOOK = { dumbbell: "gym", water: "outing", stopwatch: "session" } as const;

const noGroups = (): Record<RowerGroup, number> => Object.fromEntries(ROWER_GROUPS.map((g) => [g, 0])) as Record<RowerGroup, number>;

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** The sessions of one day, in time order (races and events, which have no time, first). `members` give each answer its
 * group; an answer from someone not among them counts as Not set. */
export function sessionsOnDay(day: Date, data: MonthData, members: ClubMember[] = []): AgendaSession[] {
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
      groups: groupsOf(answered), boats: [], cancelled: false, asksAvailability: e.asksAvailability,
    };
  });

  const timed: AgendaSession[] = [];
  for (const p of practicesOn(data, day)) {
    const c = p.cancelled ? { available: 0, cant: 0, noAnswer: 0 } : countsFor(data, p);
    const audience = data.practiceAudiences[p.id] ?? new Set<string>();
    const going = p.cancelled ? [] : (data.responses[p.id] ?? []).filter((r) => r.answer === "going" && audience.has(r.userId)).map((r) => r.userId);
    timed.push({
      id: p.id, kind: "practice", look: PRACTICE_LOOK[icon(p)], start: p.startsAt, title: p.title ?? "Session", coming: c.available, cant: c.cant,
      noAnswer: c.noAnswer, groups: groupsOf([...new Set(going)]), boats: names(waterIn(data, p).map((w) => w.id)), cancelled: p.cancelled, asksAvailability: true,
    });
  }
  for (const w of otherWorkoutsOn(data, day)) {
    timed.push({
      id: w.id, kind: "land", look: "erg", start: workoutStart(w), title: w.title, coming: 0, cant: 0, noAnswer: 0, groups: noGroups(), boats: [], cancelled: false, asksAvailability: false,
    });
  }
  for (const w of waterSessionsOn(data, day)) {
    timed.push({
      id: w.id, kind: "water", look: "outing", start: w.startsAt, title: w.title, coming: 0, cant: 0, noAnswer: 0, groups: noGroups(), boats: names([w.id]), cancelled: false, asksAvailability: false,
    });
  }
  // A land session with no set time sorts to the start of its day.
  const at = (s: AgendaSession) => (s.start ?? day).getTime();
  timed.sort((a, b) => at(a) - at(b));
  return [...events, ...timed];
}

/** Seven days from `from` (the club's week start), each with its sessions. */
export function weekAgenda(from: Date, data: MonthData, today: Date, members: ClubMember[] = []): AgendaDay[] {
  const start = startOfDay(from);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    return { day, isToday: sameDay(day, today), sessions: sessionsOnDay(day, data, members) };
  });
}

/** The first session starting at or after `now`, or null. Races and events (no time) never count as "next". */
export function nextSessionId(days: AgendaDay[], now: Date): string | null {
  for (const d of days) {
    for (const s of d.sessions) if (s.start && s.start.getTime() >= now.getTime()) return s.id;
  }
  return null;
}
