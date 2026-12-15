// Port of Core/Services/ShareCardRules.swift: what goes on the picture a coach shares to WhatsApp (decision 110): the
// week's rows, one workout's pieces, the date range and the footer.
import { dayLabel, parseDay, time, weekdayShort } from "./calendarRules";
import type { ClubEvent, CoachWorkout, Practice, WaterSession, WorkoutPiece } from "./calendarTypes";
import { sessions as foldedSessions, standalone, workoutStart } from "./practiceFold";
import { clock, pieceRateText, piecesSummary, pieceTitle, rateText, restText, splitText, splitTenthsText } from "./workoutRules";

export const footer = "Say if you can make it at rowingpals.com/go";
export const link = "https://rowingpals.com/go";

/** Core/Models/ShareAudience: the whole club, or one squad. */
export type ShareAudience = { kind: "club" } | { kind: "squad"; id: string };

/** Core/Models/ShareCardRow. */
export interface ShareCardRow {
  id: string;
  start: Date;
  /** "Tue". */
  dayText: string;
  /** "06:30", or null for a row with no set time. */
  timeText: string | null;
  title: string;
  detail: string | null;
}

/** A race or event as the card reads it: who it is for and where. */
export type ShareEvent = ClubEvent & { place?: string | null; squadIds?: string[] };

export interface DateRange {
  start: Date;
  /** Exclusive, as a week's is. */
  end: Date;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// MARK: - Week

export function weekRows(o: {
  practices: Practice[]; workouts: CoachWorkout[]; water: WaterSession[]; events: ShareEvent[]; audience: ShareAudience; range: DateRange;
}): ShareCardRow[] {
  const { practices, workouts, water, events, audience, range } = o;
  const rows: ShareCardRow[] = [];

  for (const practice of practices) {
    if (practice.cancelled || !keepsSquads(practice.squadIds, audience) || !inRange(range, practice.startsAt)) continue;
    const detail = [practice.place, boatsText(foldedSessions(practice, water))].filter((x): x is string => x !== null);
    rows.push(row(`practice-${practice.id}`, practice.startsAt, true, practice.title ?? "Session", detail.length === 0 ? null : detail.join(" · ")));
  }

  for (const workout of workouts) {
    if (workout.audience === "rowers" || !keepsWorkout(workout, audience)) continue;
    const set = workoutStart(workout);
    const start = set ?? parseDay(workout.workoutDate);
    if (!start || !inRange(range, start)) continue;
    const pieces = workout.pieces ?? [];
    const summary = piecesSummary(pieces) ?? workout.title;
    const rest = restText(pieces);
    const extras = [rateText(pieces), rest === null ? null : restLine(rest)].filter((x): x is string => x !== null);
    rows.push(row(`workout-${workout.id}`, start, set !== null, `Erg · ${summary}`, extras.length === 0 ? null : extras.join(" · ")));
  }

  // Boats planned for an open practice are on its row (decision 123); only the rest get their own.
  for (const session of standalone(water, practices)) {
    if (!inRange(range, session.startsAt) || !keepsSession(session, practices, events, audience)) continue;
    rows.push(row(`water-${session.id}`, session.startsAt, true, "Water", session.meetAt === null ? null : `meet ${session.meetAt}`));
  }

  for (const event of events) {
    if (!keepsSquads(event.squadIds ?? [], audience)) continue;
    const first = parseDay(event.firstDay), last = parseDay(event.lastDay);
    if (!first || !last) continue;
    const rangeStart = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate());
    const begin = first > rangeStart ? first : rangeStart;
    if (begin > last || !inRange(range, begin)) continue;
    rows.push(row(`event-${event.id}`, begin, false, event.name, event.place ?? null));
  }

  return rows.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** "24–30 Nov", or across months "28 Nov – 4 Dec". The range's end is exclusive, as a week's is. */
export function dateRangeText(range: DateRange): string {
  const first = range.start;
  const last = range.end > range.start ? new Date(range.end.getTime() - 1) : range.start;
  const month = MONTH_SHORT[last.getMonth()];
  if (first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()) {
    if (first.getDate() === last.getDate()) return `${last.getDate()} ${month}`;
    return `${first.getDate()}–${last.getDate()} ${month}`;
  }
  return `${first.getDate()} ${MONTH_SHORT[first.getMonth()]} – ${last.getDate()} ${month}`;
}

// MARK: - Workout

/** One row per piece. */
export function workoutRows(workout: CoachWorkout): ShareCardRow[] {
  return (workout.pieces ?? []).map((piece, index) => ({
    id: `piece-${index}`, start: new Date(0), dayText: "", timeText: null, title: pieceTitle(piece), detail: pieceDetail(piece),
  }));
}

/** The same with the squad's average on each piece, once there are results. `averages` is one per rep, in order; a piece
 * rowed more than once shows the average of its reps. No rower's name or number goes on the picture. */
export function resultRows(workout: CoachWorkout, averages: readonly (number | null)[]): ShareCardRow[] {
  let at = 0;
  return workoutRows(workout).map((row, index) => {
    const count = Math.max(1, workout.pieces?.[index]?.reps ?? 1);
    const mine = averages.slice(at, at + count).filter((ms): ms is number => ms !== null);
    at += count;
    if (mine.length === 0) return row;
    const average = `Squad average ${splitTenthsText(Math.round(mine.reduce((a, b) => a + b, 0) / mine.length))} /500m`;
    return { ...row, detail: row.detail === null ? average : `${row.detail} · ${average}` };
  });
}

/** A piece's targets on the card: "rate 26–28 · split 1:42 · 5:00 rest", or null with none. */
export function pieceDetail(piece: WorkoutPiece): string | null {
  const parts: string[] = [];
  const rate = pieceRateText(piece);
  if (rate !== null) parts.push(`rate ${rate}`);
  if (piece.splitMs !== null) parts.push(`split ${splitText(piece.splitMs)}`);
  if (piece.restMs !== null && piece.restMs > 0) parts.push(restLine(clock(piece.restMs)));
  return parts.length === 0 ? null : parts.join(" · ");
}

/** "Novice men · Wed 25 Nov · 06:30 · UT2": who the workout is for, when, then its zone when one was chosen or it's a
 * test day (AN). */
export function workoutSubheading(workout: CoachWorkout, clubName: string, squads: Record<string, string>): string {
  const parts = [workoutAudience(workout, clubName, squads), whenWords(workout)];
  if (workout.zone != null || workout.testKey != null) parts.push(zoneOf(workout));
  return parts.join(" · ");
}

/** Who the workout card is for: its squads' names, or the club. A workout set for chosen rowers is named by the club, as
 * no rower's name goes on the picture. */
export function workoutAudience(workout: CoachWorkout, clubName: string, squads: Record<string, string>): string {
  if (workout.audience === "squads") {
    const names = (workout.squadIds ?? []).map((id) => squads[id]).filter((n): n is string => n !== undefined).sort(byName);
    return names.length === 0 ? clubName : names.join(", ");
  }
  return clubName;
}

// MARK: - Private

const byName = (a: string, b: string) => a.localeCompare(b);

/** The zone a workout is rowed in: its own, AN on a test day, UT2 when none was chosen (WorkoutRules.zone). */
const zoneOf = (workout: Pick<CoachWorkout, "zone" | "testKey">): string => (workout.testKey != null ? "AN" : workout.zone ?? "UT2");

function whenWords(workout: CoachWorkout): string {
  const day = parseDay(workout.workoutDate);
  if (!day) return workout.workoutDate;
  return workout.startTime ? `${dayLabel(day)} · ${workout.startTime.slice(0, 5)}` : dayLabel(day);
}

/** "5:00 rest". */
const restLine = (text: string): string => `${text} rest`;

function row(id: string, start: Date, timed: boolean, title: string, detail: string | null): ShareCardRow {
  const day = weekdayShort(start);
  return { id, start, dayText: day.charAt(0) + day.slice(1).toLowerCase(), timeText: timed ? time(start) : null, title, detail };
}

/** The range's end is exclusive, as a week's is. */
const inRange = (range: DateRange, date: Date): boolean => date >= range.start && date < range.end;

function keepsSquads(squadIds: string[], audience: ShareAudience): boolean {
  return audience.kind === "club" || squadIds.length === 0 || squadIds.includes(audience.id);
}

function keepsWorkout(workout: CoachWorkout, audience: ShareAudience): boolean {
  return audience.kind === "club" || workout.audience === undefined || workout.audience === "club" || (workout.squadIds ?? []).includes(audience.id);
}

/** "Boats planned", with " · meet 06:15" from the first session that has a meet time; null with none. */
function boatsText(sessions: WaterSession[]): string | null {
  if (sessions.length === 0) return null;
  const meet = sessions.find((s) => s.meetAt !== null)?.meetAt;
  return meet == null ? "Boats planned" : `Boats planned · meet ${meet}`;
}

function keepsSession(session: WaterSession, practices: Practice[], events: ShareEvent[], audience: ShareAudience): boolean {
  const practice = session.practiceId === null ? undefined : practices.find((p) => p.id === session.practiceId);
  if (practice) return keepsSquads(practice.squadIds, audience);
  const event = session.eventId === null ? undefined : events.find((e) => e.id === session.eventId);
  if (event) return keepsSquads(event.squadIds ?? [], audience);
  return true;
}
