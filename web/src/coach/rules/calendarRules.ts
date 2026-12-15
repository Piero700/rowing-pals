// Port of Core/Services/CalendarRules.swift (decisions 39, 68, 69, 115): the Calendar's arithmetic,
// free of the network. Dates are local `Date`s (the browser's zone); "days" are local midnights.

import type {
  AttendanceMark,
  AttendanceMarkLogEntry,
  ClubEvent,
  ClubTerm,
  EventResponse,
  Practice,
  PracticeAnswer,
  PracticeResponse,
  RegisterMark,
  WeekStart,
} from "./calendarTypes";
import { markAttended, markCounted } from "./calendarTypes";

export type { WeekStart } from "./calendarTypes";

const pad = (n: number) => String(n).padStart(2, "0");
const MS_MINUTE = 60_000;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

// MARK: - Days

/** Calendar arithmetic in local time, so a clock change never shifts the day. */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** `date` as "YYYY-MM-DD" in the local calendar (WorkoutRules.dayText). */
export function dayText(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local midnight of a "YYYY-MM-DD" day, or null when it isn't one (WorkoutRules.day). */
export function parseDay(text: string): Date | null {
  const parts = text.split("-").map((p) => parseInt(p, 10)).filter((n) => !Number.isNaN(n));
  if (parts.length !== 3) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

/** `parseDay` for a day the database gave us: an Invalid Date, never null, if it somehow isn't one. */
export function dayDate(text: string): Date {
  return parseDay(text) ?? new Date(NaN);
}

const isSameDay = (a: Date, b: Date) => dayText(a) === dayText(b);

// MARK: - Weeks and months

const firstWeekday = (startsOn: WeekStart) => (startsOn === "monday" ? 1 : 0);

/** Local midnight of the first day of the week holding `date`. */
export function weekStart(date: Date, startsOn: WeekStart): Date {
  const back = (date.getDay() - firstWeekday(startsOn) + 7) % 7;
  return addDays(date, -back);
}

/** The seven days of the week starting `start`. */
export function days(weekStarting: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStarting, i));
}

/** A month as the coach's Calendar draws it: whole weeks from the club's first weekday, with null
 * for the days before the 1st and after the last (Swift's `monthGrid`, flat). */
export function monthGridBlanks(month: Date, startsOn: WeekStart): (Date | null)[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leading = (first.getDay() - firstWeekday(startsOn) + 7) % 7;
  const grid: (Date | null)[] = Array(leading).fill(null);
  for (let i = 0; i < count; i++) grid.push(addDays(first, i));
  while (grid.length % 7 !== 0) grid.push(null);
  return grid;
}

/** The month's weeks (decision 115; Swift's `monthWeeks`): every week that holds a day of the month,
 * each its seven days from the club's first weekday, days of the months either side included. */
export function monthWeeks(month: Date, startsOn: WeekStart): Date[][] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const weeks: Date[][] = [];
  for (let start = weekStart(first, startsOn); start < end; start = addDays(start, 7)) weeks.push(days(start));
  return weeks;
}

/** The month as the web Calendar draws it: the same weeks as `monthWeeks`. */
export function monthGrid(month: Date, startsOn: WeekStart): Date[][] {
  return monthWeeks(month, startsOn);
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Mon", "Tue"… along the top of the month on the web, starting on the club's day. */
export const weekdayNames = (startsOn: WeekStart): string[] =>
  Array.from({ length: 7 }, (_, i) => WEEKDAY_SHORT[(firstWeekday(startsOn) + i) % 7]);

/** The weekday letters along the top of the month, starting on the club's day. */
export function weekdayInitials(startsOn: WeekStart): string[] {
  return Array.from({ length: 7 }, (_, i) => WEEKDAY_INITIALS[(firstWeekday(startsOn) + i) % 7]);
}

// MARK: - A rower's answers

/** Answers can change until the practice starts; a cancelled one takes none. */
export function canAnswer(practice: Pick<Practice, "cancelled" | "startsAt">, now: Date): boolean {
  return !practice.cancelled && now.getTime() < practice.startsAt.getTime();
}

/** Check-in opens 30 minutes before the start and closes at the end. */
export function canCheckIn(p: { startsAt: Date; endsAt: Date; cancelled: boolean }, now: Date): boolean {
  return !p.cancelled && now.getTime() >= p.startsAt.getTime() - 30 * MS_MINUTE && now.getTime() <= p.endsAt.getTime();
}

/** How a day stands beside its date: "Both sessions", "Evening only", "Can’t make it", "Not answered"…
 * `sessions` are that day's practices in time order with the rower's answer to each. */
export function daySummary(sessions: { practice: Pick<Practice, "startsAt">; answer: PracticeAnswer | null }[]): string {
  const answered = sessions.filter((s) => s.answer !== null);
  if (answered.length === 0) return "Not answered";
  if (answered.length < sessions.length) return `${answered.length} of ${sessions.length} answered`;
  const going = sessions.filter((s) => s.answer === "going");
  if (going.length === 0) return "Can’t make it";
  if (going.length === sessions.length) {
    if (sessions.length === 1) return "Available";
    if (sessions.length === 2) return "Both sessions";
    return `All ${sessions.length} sessions`;
  }
  if (going.length === 1 && sessions.length === 2) {
    return going[0].practice.startsAt.getHours() < 12 ? "Morning only" : "Evening only";
  }
  return `${going.length} of ${sessions.length} sessions`;
}

/** "Available for the other N": the practices still open to an answer that have none yet. */
export function unanswered<P extends Pick<Practice, "id" | "cancelled" | "startsAt">>(
  practices: P[],
  answers: Record<string, PracticeAnswer | null | undefined>,
  now: Date,
): P[] {
  return practices.filter((p) => canAnswer(p, now) && (answers[p.id] ?? null) === null);
}

// MARK: - The coach's view of a practice

export interface Counts {
  available: number;
  cant: number;
  noAnswer: number;
}

/** Available, Can't and no answer among everyone a practice is for. */
export function counts(audience: Set<string>, responses: Pick<PracticeResponse, "userId" | "answer">[]): Counts {
  const byUser = new Map<string, PracticeAnswer | null>();
  for (const r of responses) if (!byUser.has(r.userId)) byUser.set(r.userId, r.answer);
  const result: Counts = { available: 0, cant: 0, noAnswer: 0 };
  for (const user of audience) {
    const answer = byUser.get(user) ?? null;
    if (answer === "going") result.available += 1;
    else if (answer === "cant") result.cant += 1;
    else result.noAnswer += 1;
  }
  return result;
}

/** Can race (or come), can't and no answer among everyone an event is for (Swift's `counts(audience:eventResponses:)`). */
export function eventCounts(audience: Set<string>, eventResponses: Pick<EventResponse, "userId" | "canCome">[]): Counts {
  const byUser = new Map<string, boolean>();
  for (const r of eventResponses) if (!byUser.has(r.userId)) byUser.set(r.userId, r.canCome);
  const result: Counts = { available: 0, cant: 0, noAnswer: 0 };
  for (const user of audience) {
    const canCome = byUser.get(user);
    if (canCome === true) result.available += 1;
    else if (canCome === false) result.cant += 1;
    else result.noAnswer += 1;
  }
  return result;
}

/** "every Friday" for a practice in a weekly series; null for a one-off. */
export function repeatCaption(practice: Pick<Practice, "seriesId" | "startsAt">): string | null {
  if (practice.seriesId === null) return null;
  return `every ${DAY_NAMES[practice.startsAt.getDay()]}`;
}

// MARK: - Attendance totals

export interface Totals {
  attended: number;
  counted: number;
}

/** Null with nothing counted yet. */
export function share(totals: Totals): number | null {
  return totals.counted === 0 ? null : totals.attended / totals.counted;
}

/** "86%", or null. */
export function percentText(totals: Totals): string | null {
  const s = share(totals);
  return s === null ? null : `${Math.round(s * 100)}%`;
}

/** Present and Late count as attended; Excused is left out (decision 39). */
export function totals(marks: RegisterMark[]): Totals {
  const result: Totals = { attended: 0, counted: 0 };
  for (const mark of marks) {
    if (!markCounted(mark)) continue;
    result.counted += 1;
    if (markAttended(mark)) result.attended += 1;
  }
  return result;
}

/** Attendance among `userIds` from the marks given (Swift's `totals(_:of:)`). */
export function totalsOf(marks: Pick<AttendanceMark, "userId" | "mark">[], userIds: Set<string>): Totals {
  return totals(marks.filter((m) => userIds.has(m.userId)).map((m) => m.mark));
}

// MARK: - Practice times

/** A practice ends two hours after it starts unless the coach says otherwise (user, 2026-10-17),
 * on the same day: a late start ends at 23:59. */
export function defaultEnd(start: Date): Date {
  const twoHours = new Date(start.getTime() + 2 * 60 * MS_MINUTE);
  return isSameDay(twoHours, start) ? twoHours : latestEnd(start);
}

/** The end can't be before the start: the earliest it can be is a minute after. */
export function earliestEnd(start: Date): Date {
  return new Date(start.getTime() + MS_MINUTE);
}

/** 23:59 on the practice's day. */
export function latestEnd(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 0);
}

// MARK: - Register

/** The mark a register row starts on before the coach has saved one (CoachPracticeRegister):
 * checked in → Present; posted a session that day → Present, shown as "Suggested"; said
 * can't → Excused; said available but neither checked in nor posted → Absent; otherwise none. */
export function startingMark(
  answer: PracticeAnswer | null,
  checkedIn: boolean,
  postedSession: boolean,
): { mark: RegisterMark | null; isSuggested: boolean } {
  if (checkedIn) return { mark: "present", isSuggested: false };
  if (postedSession) return { mark: "present", isSuggested: true };
  if (answer === "cant") return { mark: "excused", isSuggested: false };
  if (answer === "going") return { mark: "absent", isSuggested: false };
  return { mark: null, isSuggested: false };
}

/** A rower's line on the register: "Said available · checked in 17:22", "Can’t make it ·
 * “Exam tomorrow”", "No reply · posted a session today". */
export function registerLine(
  answer: PracticeAnswer | null,
  reason: string | null,
  checkedInAt: Date | null,
  postedSession: boolean,
): string {
  const parts = [answer === "going" ? "Said available" : answer === "cant" ? "Can’t make it" : "No reply"];
  if (answer === "cant" && reason) parts.push(`“${reason}”`);
  if (checkedInAt) parts.push(`checked in ${time(checkedInAt)}`);
  else if (postedSession) parts.push("posted on the erg today");
  return parts.join(" · ");
}

/** The latest change to a rower's saved mark, from the log in time order: the mark before it,
 * the new one, and who set it when. Null when the mark was only ever set once. */
export function lastChange(
  log: AttendanceMarkLogEntry[],
): { from: RegisterMark; to: AttendanceMarkLogEntry } | null {
  const ordered = [...log].sort((a, b) => a.setAt.getTime() - b.setAt.getTime());
  if (ordered.length < 2) return null;
  const last = ordered[ordered.length - 1];
  const before = ordered[ordered.length - 2];
  if (before.mark === last.mark) return null;
  return { from: before.mark, to: last };
}

/** The term holding `day` ("YYYY-MM-DD"), or null between terms. */
export function term(day: string, terms: ClubTerm[]): ClubTerm | null {
  return terms.find((t) => t.startsOn <= day && day <= t.endsOn) ?? null;
}

/** "Autumn · 29 Sep – 5 Dec". */
export function termText(t: ClubTerm): string {
  const start = parseDay(t.startsOn);
  const end = parseDay(t.endsOn);
  if (!start || !end) return t.name;
  return `${t.name} · ${shortDay(start)} – ${shortDay(end)}`;
}

// MARK: - Events

/** Whether a race or event covers `day` ("YYYY-MM-DD" strings compare in order). */
export function eventCovers(event: Pick<ClubEvent, "firstDay" | "lastDay">, day: string): boolean {
  return event.firstDay <= day && day <= event.lastDay;
}

/** "Sat 31 Oct", or "Sat 31 Oct – Sun 1 Nov" for more than one day. */
export function eventDays(event: Pick<ClubEvent, "firstDay" | "lastDay">): string {
  const first = parseDay(event.firstDay);
  if (!first) return event.firstDay;
  const last = parseDay(event.lastDay);
  if (event.lastDay === event.firstDay || !last) return dayLabel(first);
  return `${dayLabel(first)} – ${dayLabel(last)}`;
}

// MARK: - Text (en-GB)

export const shortDay = (d: Date) => `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;

/** "Fri 16 Oct". */
export function dayLabel(date: Date): string {
  return `${DAY_SHORT[date.getDay()]} ${shortDay(date)}`;
}

/** "Mon". */
export const weekdayName = (date: Date): string => DAY_SHORT[date.getDay()];

/** "MON". */
export function weekdayShort(date: Date): string {
  return DAY_SHORT[date.getDay()].toUpperCase();
}

/** "06:30". */
export function time(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "October 2026". */
export function monthTitle(date: Date): string {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}
