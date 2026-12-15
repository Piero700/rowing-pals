// The Club overview's four cards (decision 125, spec section 10), worked out from the reads Calendar, Who's available,
// Attendance, Workouts and Needs you already make. Pure: no DOM, no network. The Coach and Squad filter narrows every card.
import type { SessionBoat } from "../boats/boatService";
import type { MonthData } from "../calendar/calendarTypes";
import type { ClubSquad } from "../club/clubService";
import type { NeedLine } from "../needs/needsYouRules";
import { seats } from "../rules/boatRules";
import { addDays, dayText } from "../rules/calendarRules";
import type { AttendanceMark, ClubMember, Practice } from "../rules/calendarTypes";
import { startOfDay } from "../rules/dates";
import type { WorkoutStatus } from "../rules/workoutRules";
import { filterLines, filterPractices, squadsInView, type CoachFilter } from "../shared/coachFilter";

export type OverviewCards = {
  planned: { practices: number; withBoats: number; emptySeats: number };
  coming: { bySquad: { squadId: string | null; name: string; answered: number; of: number }[] };
  records: { registersTaken: number; firstUntaken: string | null; pastPractices: number; workoutsComplete: number; workouts: number };
  attention: {
    bySquad: { squadId: string | null; name: string; count: number }[];
    byCoach: { coachId: string; name: string; assigned: number }[];
    unassigned: number;
    flaggedRowers: number;
  };
};

/** A workout as the overview counts it: when it was, who it is for and each of them's status (the Workouts service's
 * `statuses` for that workout). */
export interface OverviewWorkout {
  id: string;
  /** "YYYY-MM-DD". */
  workoutDate: string;
  audience: ReadonlySet<string>;
  statuses: ReadonlyMap<string, WorkoutStatus>;
}

export interface OverviewInput {
  /** The practices, answers and water sessions of the days both windows cover (merge two months when they straddle one). */
  month: MonthData;
  /** Needs you's open lines. */
  lines: NeedLine[];
  /** Assigned follow-ups, by line key. */
  followUps: Map<string, { coachId: string }>;
  squadCoaches: Map<string, string[]>;
  workouts: OverviewWorkout[];
  /** The club's rowing members (names, and who is a rower). */
  members: ClubMember[];
  /** Squad membership. */
  squads: ClubSquad[];
  /** The register's marks for the last 7 days' practices. */
  marks: AttendanceMark[];
  /** The boats of the next 7 days' water sessions. */
  boats: SessionBoat[];
  /** The club members who are coaches now, and every member's name (to name someone who has stopped coaching). */
  coaches: { id: string; name: string }[];
  people: Map<string, string>;
  /** The Coach and Squad filter, already resolved, and the signed-in coach's id. */
  filter: CoachFilter;
  myId: string;
}

export const WHOLE_CLUB = "Whole club";
export const NO_SQUAD = "No squad";
/** Boat lines belong to no rower, so no squad. */
export const BOATS = "Boats";

const NEVER = { coach: "all", squad: "all" } as const satisfies CoachFilter;
const viewOf = (i: Pick<OverviewInput, "filter" | "squadCoaches" | "myId">) => squadsInView(i.filter ?? NEVER, i.squadCoaches, i.myId);

/** The next 7 days: today through today + 6. */
export const nextWindow = (today: Date): { from: Date; to: Date } => ({ from: startOfDay(today), to: addDays(startOfDay(today), 7) });
/** The last 7 days: today − 7 through yesterday. */
export const lastWindow = (today: Date): { from: Date; to: Date } => ({ from: addDays(startOfDay(today), -7), to: startOfDay(today) });

/** The first day of each month the two windows touch: one, or two when they straddle a month end. */
export function monthsToLoad(today: Date): Date[] {
  const first = lastWindow(today).from;
  const last = addDays(nextWindow(today).to, -1);
  const months: Date[] = [];
  for (let m = new Date(first.getFullYear(), first.getMonth(), 1); m <= last; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) months.push(m);
  return months;
}

/** Two loaded months as one: the weeks they show overlap, so anything read twice is kept once. */
export function mergeMonths(a: MonthData, b: MonthData): MonthData {
  const once = <T extends { id: string }>(x: T[], y: T[]) => [...new Map([...x, ...y].map((v) => [v.id, v])).values()];
  return {
    ...a,
    from: a.from < b.from ? a.from : b.from,
    to: a.to > b.to ? a.to : b.to,
    practices: once(a.practices, b.practices),
    practiceAudiences: { ...a.practiceAudiences, ...b.practiceAudiences },
    responses: { ...a.responses, ...b.responses },
    events: once(a.events, b.events),
    eventAudiences: { ...a.eventAudiences, ...b.eventAudiences },
    eventResponses: { ...a.eventResponses, ...b.eventResponses },
    waterSessions: once(a.waterSessions, b.waterSessions),
    waterBoats: { ...a.waterBoats, ...b.waterBoats },
    waterBoatNames: a.waterBoatNames || b.waterBoatNames ? { ...a.waterBoatNames, ...b.waterBoatNames } : undefined,
    terms: once(a.terms, b.terms),
    workouts: once(a.workouts, b.workouts),
    squadNames: { ...a.squadNames, ...b.squadNames },
  };
}

const within = (p: Practice, w: { from: Date; to: Date }) => !p.cancelled && p.startsAt >= w.from && p.startsAt < w.to;

/** The squads a rower is in, by rower id. */
function squadsByRower(squads: readonly ClubSquad[]): Map<string, string[]> {
  const of = new Map<string, string[]>();
  for (const s of squads) for (const id of s.memberIds) of.set(id, [...(of.get(id) ?? []), s.id]);
  return of;
}

const inView = (ids: readonly string[], view: Set<string> | null) => view === null || ids.some((id) => view.has(id));

/** The practices of a window, for the squads in view. */
function practicesIn(i: OverviewInput, w: { from: Date; to: Date }): Practice[] {
  return filterPractices(i.month.practices.filter((p) => within(p, w)), viewOf(i));
}

// MARK: - Sessions planned and crewed

export function plannedCard(i: Pick<OverviewInput, "month" | "boats" | "squads" | "filter" | "squadCoaches" | "myId">, today: Date): OverviewCards["planned"] {
  const practices = practicesIn(i as OverviewInput, nextWindow(today));
  const ids = new Set(practices.map((p) => p.id));
  const sessionsOf = new Map<string, string[]>();
  for (const s of i.month.waterSessions) {
    if (s.practiceId !== null && ids.has(s.practiceId)) sessionsOf.set(s.practiceId, [...(sessionsOf.get(s.practiceId) ?? []), s.id]);
  }
  let withBoats = 0;
  let emptySeats = 0;
  for (const p of practices) {
    const sessionIds = new Set(sessionsOf.get(p.id) ?? []);
    const boats = i.boats.filter((b) => sessionIds.has(b.sessionId));
    if (boats.length > 0) withBoats += 1;
    for (const boat of boats) {
      const all = seats(boat.boatType);
      const filled = boat.seats.filter((s) => all.includes(s.seat)).length;
      emptySeats += Math.max(0, all.length - filled);
    }
  }
  return { practices: practices.length, withBoats, emptySeats };
}

// MARK: - Who's coming

export interface ComingGroup {
  squadId: string | null;
  name: string;
  answered: number;
  of: number;
  /** The rowers with a practice still unanswered, for Remind. */
  unansweredIds: string[];
}

/** Each invitation (a rower and a practice) counts once, in the practice's squad the rower is in, or "Whole club" for a
 * practice with no squads, or "No squad" for a rower invited who is in none of its squads. */
export function comingGroups(i: Pick<OverviewInput, "month" | "members" | "squads" | "filter" | "squadCoaches" | "myId">, today: Date): ComingGroup[] {
  const view = viewOf(i);
  const of = squadsByRower(i.squads);
  const rowers = new Set(i.members.map((m) => m.id));
  const names = new Map(i.squads.map((s) => [s.id, s.name]));
  const groups = new Map<string, ComingGroup & { rank: number; unanswered: Set<string> }>();
  const group = (key: string, squadId: string | null, name: string, rank: number) => {
    const found = groups.get(key);
    if (found) return found;
    const made = { squadId, name, answered: 0, of: 0, unansweredIds: [], rank, unanswered: new Set<string>() };
    groups.set(key, made);
    return made;
  };
  for (const p of practicesIn(i as OverviewInput, nextWindow(today))) {
    const answers = new Map((i.month.responses[p.id] ?? []).map((r) => [r.userId, r.answer]));
    for (const rower of i.month.practiceAudiences[p.id] ?? []) {
      if (!rowers.has(rower)) continue;
      const mine = of.get(rower) ?? [];
      if (!inView(mine, view)) continue;
      const targets = p.squadIds.length === 0
        ? [group("whole", null, WHOLE_CLUB, 1000)]
        : p.squadIds.filter((s) => mine.includes(s)).map((s) => group(s, s, names.get(s) ?? i.month.squadNames[s] ?? "Squad", 0));
      if (targets.length === 0) targets.push(group("none", null, NO_SQUAD, 1001));
      const answered = answers.get(rower) != null;
      for (const g of targets) {
        g.of += 1;
        if (answered) g.answered += 1;
        else g.unanswered.add(rower);
      }
    }
  }
  const order = new Map(i.squads.map((s, n) => [s.id, n]));
  return [...groups.values()]
    .sort((a, b) => a.rank - b.rank || (order.get(a.squadId ?? "") ?? 0) - (order.get(b.squadId ?? "") ?? 0) || a.name.localeCompare(b.name, "en-GB"))
    .map(({ squadId, name, answered, of: total, unanswered }) => ({ squadId, name, answered, of: total, unansweredIds: [...unanswered] }));
}

export function comingCard(i: Parameters<typeof comingGroups>[0], today: Date): OverviewCards["coming"] {
  return { bySquad: comingGroups(i, today).map(({ squadId, name, answered, of }) => ({ squadId, name, answered, of })) };
}

// MARK: - Records up to date

/** The last 7 days' workouts for the squads in view, whether or not anyone checked in. */
export function windowWorkouts(i: Pick<OverviewInput, "workouts" | "squads" | "filter" | "squadCoaches" | "myId">, today: Date): OverviewWorkout[] {
  const window = lastWindow(today);
  const from = dayText(window.from);
  const to = dayText(window.to);
  const view = viewOf(i);
  const of = squadsByRower(i.squads);
  return i.workouts.filter((w) => w.workoutDate >= from && w.workoutDate < to && (view === null || [...w.audience].some((id) => inView(of.get(id) ?? [], view))));
}

export function recordsCard(i: Pick<OverviewInput, "month" | "marks" | "workouts" | "squads" | "filter" | "squadCoaches" | "myId">, today: Date): OverviewCards["records"] {
  const window = lastWindow(today);
  const past = practicesIn(i as OverviewInput, window);
  const marked = new Set(i.marks.map((m) => m.practiceId));
  const view = viewOf(i);
  const of = squadsByRower(i.squads);
  const mine = (id: string) => view === null || inView(of.get(id) ?? [], view);
  const from = dayText(window.from);
  const to = dayText(window.to);
  // Who checked in that day, from the practices' check-ins.
  const checkedIn = (day: string): Set<string> => {
    const ids = new Set<string>();
    for (const p of i.month.practices) {
      if (p.cancelled || dayText(p.startsAt) !== day) continue;
      for (const r of i.month.responses[p.id] ?? []) if (r.checkedInAt !== null) ids.add(r.userId);
    }
    return ids;
  };
  const came = (w: OverviewWorkout) => [...checkedIn(w.workoutDate)].filter((r) => w.audience.has(r) && mine(r));
  // A workout nobody checked in for is left out of both counts: the missing register already shows in "registers taken".
  const workouts = windowWorkouts(i, today).filter((w) => came(w).length > 0);
  const hasResult = (w: OverviewWorkout, rower: string) => {
    const s = w.statuses.get(rower);
    return s !== undefined && (s.kind === "done" || s.kind === "partly");
  };
  const complete = workouts.filter((w) => came(w).every((r) => hasResult(w, r)));
  return {
    registersTaken: past.filter((p) => marked.has(p.id)).length,
    /** The earliest session with no register, to open from the count; null when every one is taken. */
    firstUntaken: past.filter((p) => !marked.has(p.id)).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0]?.id ?? null,
    pastPractices: past.length,
    workoutsComplete: complete.length,
    workouts: workouts.length,
  };
}

// MARK: - Who needs attention

export function attentionCard(i: Pick<OverviewInput, "lines" | "followUps" | "squads" | "coaches" | "people" | "filter" | "squadCoaches" | "myId">): OverviewCards["attention"] {
  const of = squadsByRower(i.squads);
  const lines = filterLines(i.lines, viewOf(i), (id) => of.get(id) ?? []);
  const squadNames = new Map(i.squads.map((s) => [s.id, s.name]));
  const bySquad = new Map<string, { squadId: string | null; name: string; count: number }>();
  const bump = (key: string, squadId: string | null, name: string) => {
    const row = bySquad.get(key) ?? { squadId, name, count: 0 };
    row.count += 1;
    bySquad.set(key, row);
  };
  for (const line of lines) {
    if (line.rowerId === undefined) bump("boats", null, BOATS);
    else {
      const mine = of.get(line.rowerId) ?? [];
      if (mine.length === 0) bump("none", null, NO_SQUAD);
      else for (const s of mine) bump(s, s, squadNames.get(s) ?? "Squad");
    }
  }
  const rank = (name: string) => (name === NO_SQUAD ? 1 : name === BOATS ? 2 : 0);
  const current = new Map(i.coaches.map((c) => [c.id, c.name]));
  const byCoach = new Map<string, { coachId: string; name: string; assigned: number }>();
  let assigned = 0;
  for (const line of lines) {
    const a = i.followUps.get(line.key);
    if (!a) continue;
    assigned += 1;
    const name = current.get(a.coachId) ?? `${i.people.get(a.coachId) ?? "Someone"} (no longer a coach)`;
    const row = byCoach.get(a.coachId) ?? { coachId: a.coachId, name, assigned: 0 };
    row.assigned += 1;
    byCoach.set(a.coachId, row);
  }
  return {
    bySquad: [...bySquad.values()].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, "en-GB")),
    byCoach: [...byCoach.values()].sort((a, b) => b.assigned - a.assigned || a.name.localeCompare(b.name, "en-GB")),
    unassigned: lines.length - assigned,
    flaggedRowers: new Set(lines.flatMap((l) => (l.rowerId === undefined ? [] : [l.rowerId]))).size,
  };
}

/** All four cards. */
export function clubOverview(input: OverviewInput, today: Date): OverviewCards {
  return { planned: plannedCard(input, today), coming: comingCard(input, today), records: recordsCard(input, today), attention: attentionCard(input) };
}
