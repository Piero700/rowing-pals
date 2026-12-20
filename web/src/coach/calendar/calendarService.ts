// Port of Core/Services/CalendarService.swift (and the water-session reads the coach's Calendar makes in
// CoachCalendarViewModel.load): the month the coach's Calendar shows, and every write as the iPhone makes it.
// Every write is the database function the iPhone calls, with its parameter names; a database error is thrown as
// an Error whose message is the database's, so a screen can show it as it comes.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "../../lib/fetchAllPages";
import { addDays, dayText, lastChange, monthWeeks, weekStart } from "../rules/calendarRules";
import type {
  AttendanceMark, AttendanceMarkLogEntry, ClubMember, ClubTerm, CoachWorkout, EventResponse, PlanItem, Practice, PracticeAnswer, PracticeKind, PracticeResponse,
  RegisterMark, WaterSession, WeekStart, WorkoutAudience, WorkoutPiece,
} from "../rules/calendarTypes";
import { kindHasPlan } from "../rules/calendarTypes";
import { planColumns } from "../rules/planRules";
import { decodeClubMember } from "../rules/rowerGroup";
import type { AvailabilityWeekData, BoatCounts, CalendarEvent, EventDraft, MonthData, NextWeekData, PracticeDraft, RegisterData, Squad } from "./calendarTypes";

export type Json = Record<string, unknown>;

// MARK: - Errors and encodings

/** A database error as an Error carrying the database's own message. */
export function toError(e: unknown): Error {
  if (e instanceof Error) return e;
  const message = (e as { message?: unknown } | null)?.message;
  return new Error(typeof message === "string" && message ? message : "Something went wrong.");
}

/** The save of a practice worked but the save of its plan after it didn't: the practice exists, with its id. */
export class PlanNotSavedError extends Error {
  readonly practiceId: string;
  constructor(practiceId: string, message: string) {
    super(message);
    this.name = "PlanNotSavedError";
    this.practiceId = practiceId;
  }
}

/** An instant as the database takes it, e.g. "2026-10-20T05:30:00Z" (CalendarService.iso: no milliseconds). */
export const iso = (d: Date): string => d.toISOString().replace(/\.\d+Z$/, "Z");

/** What the iPhone sends as `TimeZone.current.identifier`. */
export const browserZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

const trimmed = (text: string): string | null => (text.trim() === "" ? null : text.trim());

export async function call(client: SupabaseClient, name: string, params: Json): Promise<unknown> {
  const { data, error } = await client.rpc(name, params);
  if (error) throw toError(error);
  return data;
}

// MARK: - Reading rows

export const str = (row: Json, key: string): string => {
  const v = row[key];
  if (typeof v !== "string") throw new Error(`A row has no ${key}.`);
  return v;
};
export const optStr = (v: unknown): string | null => (typeof v === "string" ? v : null);
const date = (row: Json, key: string): Date => new Date(str(row, key));

/** A query whose columns are chosen at run time reads as plain rows. */
type Rows = PromiseLike<{ data: Json[] | null; error: unknown }>;

/** Every row of a query, a thousand at a time. */
export async function paged<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  try {
    return await fetchAllPages<T>(page);
  } catch (e) {
    throw toError(e);
  }
}

/** `values` in groups the address of a request can hold. */
function chunks<T>(values: T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size));
  return out;
}

export async function pagedIn(
  client: SupabaseClient, table: string, columns: string, column: string, ids: string[], order: string[],
): Promise<Json[]> {
  const rows: Json[] = [];
  for (const group of chunks(ids)) {
    rows.push(...await paged<Json>((from, to) => {
      let q = client.from(table).select(columns).in(column, group);
      for (const o of order) q = q.order(o);
      return q.range(from, to) as unknown as Rows;
    }));
  }
  return rows;
}

/** Who each practice or event is for: its rows (id, user) grouped by id. */
export async function audiences(client: SupabaseClient, fn: string, param: string, idColumn: string, ids: string[]): Promise<Record<string, Set<string>>> {
  const out: Record<string, Set<string>> = {};
  if (ids.length === 0) return out;
  const rows = await paged<Json>((from, to) => client.rpc(fn, { [param]: ids }).order(idColumn).order("user_id").range(from, to));
  for (const r of rows) (out[str(r, idColumn)] ??= new Set()).add(str(r, "user_id"));
  return out;
}

/** The club's coaches who are in no squad. A coach's account is a rower's too, so the database counts them in every
 * whole-club session; here they are left out unless they're in a squad or have answered (decision 129). If it can't be
 * read nobody is left out. */
export async function coachesNotRowing(client: SupabaseClient, clubId: string): Promise<Set<string>> {
  try {
    const coaches = await paged<Json>((a, b) =>
      client.from("profiles").select("id").eq("club_id", clubId).eq("is_coach", true).order("id").range(a, b) as unknown as Rows);
    const ids = new Set(coaches.map((r) => str(r, "id")));
    if (ids.size === 0) return ids;
    for (const squad of await loadSquads(client, clubId)) for (const id of squad.memberIds) ids.delete(id);
    return ids;
  } catch (e) {
    console.warn("The club’s coaches couldn’t be read:", e instanceof Error ? e.message : e);
    return new Set();
  }
}

/** The club's rowers as a form counts them: without those coaches, as the session will once it's made. */
export async function loadRowers(client: SupabaseClient, clubId: string): Promise<ClubMember[]> {
  const [members, coaches] = await Promise.all([loadMembers(client, clubId), coachesNotRowing(client, clubId)]);
  return members.filter((m) => !coaches.has(m.id));
}

/** `audiences` without those coaches, keeping any who answered. */
export function rowersOnly(
  audiences: Record<string, Set<string>>, coaches: ReadonlySet<string>, answers: Record<string, readonly { userId: string }[]>,
): Record<string, Set<string>> {
  if (coaches.size === 0) return audiences;
  return Object.fromEntries(Object.entries(audiences).map(([id, people]) => {
    const answered = new Set((answers[id] ?? []).map((r) => r.userId));
    return [id, new Set([...people].filter((u) => !coaches.has(u) || answered.has(u)))];
  }));
}

function decodePractice(r: Json): Practice {
  const squads = Array.isArray(r.practice_squads) ? (r.practice_squads as Json[]) : [];
  return {
    id: str(r, "id"),
    clubId: str(r, "club_id"),
    seriesId: optStr(r.series_id),
    startsAt: date(r, "starts_at"),
    endsAt: date(r, "ends_at"),
    title: optStr(r.title),
    place: optStr(r.place),
    remind: typeof r.remind === "boolean" ? r.remind : true,
    cancelled: typeof r.cancelled === "boolean" ? r.cancelled : false,
    createdBy: optStr(r.created_by),
    activity: r.activity === "water" || r.activity === "erg" ? r.activity : null,
    squadIds: squads.map((s) => str(s, "squad_id")),
    ...planColumns(r),
  };
}

export function decodePracticeResponse(r: Json): PracticeResponse {
  const answer = r.answer === "going" || r.answer === "cant" ? (r.answer as PracticeAnswer) : null;
  return {
    practiceId: str(r, "practice_id"),
    userId: str(r, "user_id"),
    answer,
    reason: optStr(r.reason),
    checkedInAt: typeof r.checked_in_at === "string" ? new Date(r.checked_in_at) : null,
  };
}

function decodeEvent(r: Json): CalendarEvent {
  const kind = str(r, "kind");
  if (kind !== "race" && kind !== "event") throw new Error(`${kind} isn’t a kind of event.`);
  const squads = Array.isArray(r.event_squads) ? (r.event_squads as Json[]) : [];
  return {
    id: str(r, "id"),
    clubId: str(r, "club_id"),
    kind,
    name: str(r, "name"),
    firstDay: str(r, "first_day"),
    lastDay: str(r, "last_day"),
    place: optStr(r.place),
    note: optStr(r.note),
    asksAvailability: typeof r.asks_availability === "boolean" ? r.asks_availability : true,
    squadIds: squads.map((s) => str(s, "squad_id")),
  };
}

export function decodeEventResponse(r: Json): EventResponse {
  return { eventId: str(r, "event_id"), userId: str(r, "user_id"), canCome: str(r, "answer") === "yes", reason: optStr(r.reason) };
}

export function decodeWater(r: Json): WaterSession {
  const startsAt = date(r, "starts_at");
  return {
    id: str(r, "id"),
    clubId: str(r, "club_id"),
    practiceId: optStr(r.practice_id),
    eventId: optStr(r.event_id),
    title: str(r, "title"),
    startsAt,
    // Before the end-time migration a session has none: two hours, as a new one defaults to.
    endsAt: typeof r.ends_at === "string" ? new Date(r.ends_at) : new Date(startsAt.getTime() + 2 * 60 * 60 * 1000),
    meetAt: optStr(r.meet_at),
    plan: optStr(r.plan),
    createdBy: optStr(r.created_by),
  };
}

function groupBy<T>(items: T[], key: (t: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const item of items) (out[key(item)] ??= []).push(item);
  return out;
}

// MARK: - The month

/** The club's week start; Monday with no club row to read, or before the calendar migration has run. */
export async function weekStartOf(client: SupabaseClient, clubId: string): Promise<WeekStart> {
  const { data, error } = await client.from("clubs").select("week_starts_on").eq("id", clubId).single();
  if (error || !data) return "monday";
  return (data as Json).week_starts_on === "sunday" ? "sunday" : "monday";
}

/** The club's water sessions in the window and their boats, counted. They're extra: before the boats migration the
 * Calendar still shows, so a failed read leaves them out. */
async function waterOf(client: SupabaseClient, clubId: string, from: Date, to: Date): Promise<Pick<MonthData, "waterSessions" | "waterBoats" | "waterBoatNames">> {
  let sessions: WaterSession[];
  try {
    sessions = (await paged<Json>((a, b) =>
      client.from("water_sessions").select("*").eq("club_id", clubId)
        .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString())
        .order("starts_at").order("id").range(a, b))).map(decodeWater);
  } catch (e) {
    console.warn("Outings couldn’t be read:", toError(e).message);
    return { waterSessions: [], waterBoats: {}, waterBoatNames: {} };
  }
  // Their boats are a second extra: without them the sessions still show.
  const waterBoats: Record<string, BoatCounts> = {};
  const waterBoatNames: Record<string, string[]> = {};
  try {
    const boats = await pagedIn(client, "session_boats", "id, session_id, name, sent_at, session_boat_seats(user_id)", "session_id", sessions.map((s) => s.id), ["session_id", "position", "id"]);
    for (const [id, group] of Object.entries(groupBy(boats, (r) => str(r, "session_id")))) {
      const rowers = new Set(group.flatMap((r) => ((r.session_boat_seats as Json[] | null) ?? []).map((s) => optStr(s.user_id)).filter((u): u is string => u !== null)));
      waterBoatNames[id] = group.map((r) => optStr(r.name)).filter((n): n is string => n !== null);
      waterBoats[id] = { boats: group.length, rowers: rowers.size, sent: group.filter((r) => typeof r.sent_at === "string").length };
    }
  } catch (e) {
    console.warn("Water boats couldn’t be read:", toError(e).message);
    return { waterSessions: sessions, waterBoats: {}, waterBoatNames: {} };
  }
  return { waterSessions: sessions, waterBoats, waterBoatNames };
}

/** The club's land sessions (coach workouts) between two local days, "YYYY-MM-DD", both included. */
async function workoutsOf(client: SupabaseClient, clubId: string, first: string, last: string): Promise<CoachWorkout[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("coach_workouts").select("*, coach_workout_targets(squad_id, user_id)").eq("club_id", clubId)
      .gte("workout_date", first).lte("workout_date", last)
      .order("workout_date").order("id").range(a, b) as unknown as Rows);
  return rows.map(decodeWorkout);
}

/** A `coach_workouts` row with its `coach_workout_targets`, as `CoachWorkout`'s decoder reads it. */
export function decodeWorkout(r: Json): CoachWorkout {
  const targets = (r.coach_workout_targets as Json[] | null) ?? [];
  const ids = (key: string) => targets.map((t) => optStr(t[key])).filter((id): id is string => id !== null);
  return {
    id: str(r, "id"), clubId: str(r, "club_id"), practiceId: optStr(r.practice_id), createdBy: optStr(r.created_by), title: str(r, "title"),
    workoutDate: str(r, "workout_date"), startTime: optStr(r.start_time), description: optStr(r.description),
    zone: optStr(r.zone), timeZone: optStr(r.time_zone), testKey: optStr(r.test_key), pieces: decodePieces(r.pieces), audience: decodeAudience(r.audience),
    squadIds: ids("squad_id"), rowerIds: ids("user_id"),
  };
}

const optInt = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/** A land session's pieces as stored (WorkoutPiece's decoder: reps at least 1; a piece with no kind or value is left out). */
export function decodePieces(value: unknown): WorkoutPiece[] {
  if (!Array.isArray(value)) return [];
  const pieces: WorkoutPiece[] = [];
  for (const raw of value as Json[]) {
    const kind = raw.kind === "time" ? "time" : raw.kind === "distance" ? "distance" : null;
    const amount = optInt(raw.value);
    if (kind === null || amount === null) continue;
    pieces.push({
      kind, value: amount, reps: Math.max(1, optInt(raw.reps) ?? 1), restMs: optInt(raw.rest_ms),
      rateMin: optInt(raw.rate_min), rateMax: optInt(raw.rate_max), splitMs: optInt(raw.split_ms),
    });
  }
  return pieces;
}

const decodeAudience = (v: unknown): WorkoutAudience => (v === "squads" || v === "rowers" ? v : "club");

/** The club's squads' names by id; a failed read fails the load, as on the iPhone. */
async function squadNamesOf(client: SupabaseClient, clubId: string): Promise<Record<string, string>> {
  const rows = await paged<Json>((a, b) =>
    client.from("squads").select("id, name").eq("club_id", clubId).order("name").order("id").range(a, b) as unknown as Rows);
  return Object.fromEntries(rows.map((r) => [str(r, "id"), str(r, "name")]));
}

/** The month's Calendar as the iPhone's coach calendar loads it: every day its weeks show, with who each practice and
 * event is for and who answered. */
export async function loadMonth(client: SupabaseClient, clubId: string, month: Date): Promise<MonthData> {
  const weekStartsOn = await weekStartOf(client, clubId);
  const weeks = monthWeeks(month, weekStartsOn);
  const from = weeks[0][0];
  const to = addDays(weeks[weeks.length - 1][6], 1);
  // Races ending on or after the first day shown, or today when that is earlier (as the iPhone asks).
  const today = new Date();
  const eventsFrom = dayText(from < today ? from : today);

  const [practices, events, water, terms, workouts, squadNames] = await Promise.all([
    paged<Json>((a, b) =>
      client.from("practices").select("*, practice_squads(squad_id)").eq("club_id", clubId)
        .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString())
        .order("starts_at").order("id").range(a, b)).then((rows) => rows.map(decodePractice)),
    paged<Json>((a, b) =>
      client.from("club_events").select("*, event_squads(squad_id)").eq("club_id", clubId)
        .gte("last_day", eventsFrom).order("first_day").order("id").range(a, b)).then((rows) => rows.map(decodeEvent)),
    waterOf(client, clubId, from, to),
    paged<Json>((a, b) =>
      client.from("club_terms").select("id, name, starts_on, ends_on").eq("club_id", clubId)
        .order("starts_on").order("id").range(a, b))
      .then((rows): ClubTerm[] => rows.map((r) => ({ id: str(r, "id"), name: str(r, "name"), startsOn: str(r, "starts_on"), endsOn: str(r, "ends_on") }))),
    workoutsOf(client, clubId, dayText(from), dayText(addDays(to, -1))),
    squadNamesOf(client, clubId),
  ]);

  const practiceIds = [...new Set(practices.map((p) => p.id))];
  const eventIds = events.map((e) => e.id);
  const [coaches, practiceAudiences, answers, eventAudiences, eventAnswers] = await Promise.all([
    coachesNotRowing(client, clubId),
    audiences(client, "practice_audiences", "p_practices", "practice_id", practiceIds),
    practiceIds.length === 0 ? [] : pagedIn(client, "attendance_responses", "practice_id, user_id, answer, reason, checked_in_at", "practice_id", practiceIds, ["practice_id", "user_id"]),
    audiences(client, "event_audiences", "p_events", "event_id", eventIds),
    eventIds.length === 0 ? [] : pagedIn(client, "event_responses", "event_id, user_id, answer, reason", "event_id", eventIds, ["event_id", "user_id"]),
  ]);

  const responses = groupBy(answers.map(decodePracticeResponse), (r) => r.practiceId);
  const eventResponses = groupBy(eventAnswers.map(decodeEventResponse), (r) => r.eventId);
  return {
    weekStartsOn, from, to, practices, practiceAudiences: rowersOnly(practiceAudiences, coaches, responses), responses,
    events, eventAudiences: rowersOnly(eventAudiences, coaches, eventResponses), eventResponses,
    terms, workouts, squadNames, ...water,
  };
}

/** The club's sessions starting in [from, to), soonest first (Boats lists the outings among them that have no boats yet). */
export async function practicesBetween(client: SupabaseClient, clubId: string, from: Date, to: Date): Promise<Practice[]> {
  return (await paged<Json>((a, b) =>
    client.from("practices").select("*, practice_squads(squad_id)").eq("club_id", clubId)
      .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString())
      .order("starts_at").order("id").range(a, b))).map(decodePractice);
}

/** The practices starting in [from, to) with who each is for and who answered. */
async function practicesWithAnswers(client: SupabaseClient, clubId: string, from: Date, to: Date, notRowing?: Promise<Set<string>>): Promise<NextWeekData> {
  const reading = notRowing ?? coachesNotRowing(client, clubId);
  const practices = (await paged<Json>((a, b) =>
    client.from("practices").select("*, practice_squads(squad_id)").eq("club_id", clubId)
      .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString())
      .order("starts_at").order("id").range(a, b))).map(decodePractice);
  const ids = [...new Set(practices.map((p) => p.id))];
  const [practiceAudiences, answers] = await Promise.all([
    audiences(client, "practice_audiences", "p_practices", "practice_id", ids),
    ids.length === 0 ? [] : pagedIn(client, "attendance_responses", "practice_id, user_id, answer, reason, checked_in_at", "practice_id", ids, ["practice_id", "user_id"]),
  ]);
  const responses = groupBy(answers.map(decodePracticeResponse), (r) => r.practiceId);
  return { practices, audiences: rowersOnly(practiceAudiences, await reading, responses), responses };
}

/** Next week's practices with who each is for and who answered (the availability card on the Calendar). */
export async function loadNextWeek(client: SupabaseClient, clubId: string, weekStartsOn: WeekStart, now: Date = new Date()): Promise<NextWeekData> {
  const from = addDays(weekStart(now, weekStartsOn), 7);
  return practicesWithAnswers(client, clubId, from, addDays(from, 7));
}

/** The seven days from `from`: their practices, who each is for and who answered (This week's Needs doing). */
export const loadWeekAnswers = (client: SupabaseClient, clubId: string, from: Date): Promise<NextWeekData> =>
  practicesWithAnswers(client, clubId, from, addDays(from, 7));

/** The week Who's available shows: this one, the next, or the one holding a day. */
export type AvailabilityWeek = "this" | "next" | Date;

/** Who's available's week (AvailabilityViewModel.load): the chosen week's practices that aren't cancelled, with
 * who each is for and who answered, and the races and events from today on that ask who can come, with the same. */
export async function loadAvailabilityWeek(client: SupabaseClient, clubId: string, which: AvailabilityWeek, now: Date = new Date()): Promise<AvailabilityWeekData> {
  const weekStartsOn = await weekStartOf(client, clubId);
  const start = weekStart(now, weekStartsOn);
  const first = which === "this" ? start : which === "next" ? addDays(start, 7) : weekStart(which, weekStartsOn);
  const coaches = coachesNotRowing(client, clubId);
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const [week, allEvents] = await Promise.all([
    practicesWithAnswers(client, clubId, first, addDays(first, 7), coaches),
    paged<Json>((a, b) =>
      client.from("club_events").select("*, event_squads(squad_id)").eq("club_id", clubId)
        .gte("last_day", dayText(now)).order("first_day").order("id").range(a, b)).then((rows) => rows.map(decodeEvent)),
  ]);
  const practices = week.practices.filter((p) => !p.cancelled).sort((x, y) => x.startsAt.getTime() - y.startsAt.getTime());
  const events = allEvents.filter((e) => e.asksAvailability);
  const eventIds = events.map((e) => e.id);
  const [eventAudiences, eventAnswers] = await Promise.all([
    audiences(client, "event_audiences", "p_events", "event_id", eventIds),
    eventIds.length === 0 ? [] : pagedIn(client, "event_responses", "event_id, user_id, answer, reason", "event_id", eventIds, ["event_id", "user_id"]),
  ]);
  const eventResponses = groupBy(eventAnswers.map(decodeEventResponse), (r) => r.eventId);
  return {
    weekStartsOn, days, practices, audiences: week.audiences, responses: week.responses, events,
    eventAudiences: rowersOnly(eventAudiences, await coaches, eventResponses), eventResponses,
  };
}

// MARK: - Members

/** The club's rowing members, by name (coach-only accounts aren't rowers; decision 34). Before the coach-version
 * migration there's no side column, and gender and category give Who's available its groups (decision 123). */
export async function loadMembers(client: SupabaseClient, clubId: string): Promise<ClubMember[]> {
  const fetch = async (columns: string): Promise<ClubMember[]> =>
    (await paged<Json>((a, b) =>
      client.from("profiles").select(columns).eq("club_id", clubId).eq("is_rower", true)
        .order("display_name").order("id").range(a, b) as unknown as Rows)).map(decodeClubMember);
  try {
    return await fetch("id, display_name, side, gender, category");
  } catch {
    try {
      return await fetch("id, display_name, side");
    } catch {
      return fetch("id, display_name");
    }
  }
}

// MARK: - Squads

/** The club's squads with their members, alphabetical (CoachingService.squads(of:)). */
export async function loadSquads(client: SupabaseClient, clubId: string): Promise<Squad[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("squads").select("id, name, squad_members(user_id)").eq("club_id", clubId)
      .order("name").order("id").range(a, b) as unknown as Rows);
  return rows
    .map((r) => ({
      id: str(r, "id"),
      name: str(r, "name"),
      memberIds: (Array.isArray(r.squad_members) ? (r.squad_members as Json[]) : []).map((m) => str(m, "user_id")),
    }))
    .sort((x, y) => x.name.localeCompare(y.name, "en-GB", { sensitivity: "base" }));
}

// MARK: - Practices

/** One practice with the squads it's for (CalendarService.practice). */
export async function loadPractice(client: SupabaseClient, id: string): Promise<Practice> {
  const { data, error } = await client.from("practices").select("*, practice_squads(squad_id)").eq("id", id).single();
  if (error) throw toError(error);
  return decodePractice(data as Json);
}

/** The latest practice in a series that isn't cancelled (CalendarService.lastInSeries), or null. */
export async function lastInSeries(client: SupabaseClient, seriesId: string): Promise<Practice | null> {
  const { data, error } = await client.from("practices").select("*, practice_squads(squad_id)")
    .eq("series_id", seriesId).eq("cancelled", false).order("starts_at", { ascending: false }).limit(1);
  if (error) throw toError(error);
  const rows = (data ?? []) as Json[];
  return rows.length === 0 ? null : decodePractice(rows[0]);
}

function practiceParams(d: PracticeDraft): Json {
  return {
    p_title: trimmed(d.title), p_place: trimmed(d.place), p_starts_at: iso(d.startsAt), p_ends_at: iso(d.endsAt),
    p_squads: d.squadIds,
  };
}

/** Makes a practice, or a weekly series when `repeatUntil` is set; returns its id. */
export async function createPractice(client: SupabaseClient, d: PracticeDraft): Promise<string> {
  const data = await call(client, "create_practice", {
    ...practiceParams(d),
    p_repeat_until: d.repeatUntil ? dayText(d.repeatUntil) : null,
    p_remind: d.remind,
    p_time_zone: browserZone(),
  });
  return data as string;
}

/** Saves one practice, or it and the rest of its series (each keeps its own day). */
export async function updatePractice(client: SupabaseClient, id: string, restOfSeries: boolean, d: PracticeDraft): Promise<void> {
  await call(client, "update_practice", {
    p_practice: id, p_rest_of_series: restOfSeries, ...practiceParams(d), p_remind: d.remind, p_time_zone: browserZone(),
  });
}

/** Makes or saves an outing and its water session together (`save_outing`, decision 130); returns the session's id. */
export async function saveOuting(
  client: SupabaseClient, id: string | null, restOfSeries: boolean, d: PracticeDraft, outing: { meetAt: string; plan: string },
): Promise<string> {
  return (await call(client, "save_outing", {
    p_practice: id, p_rest_of_series: restOfSeries, ...practiceParams(d), p_meet_at: trimmed(outing.meetAt), p_plan: trimmed(outing.plan),
    p_repeat_until: d.repeatUntil ? dayText(d.repeatUntil) : null, p_remind: d.remind, p_time_zone: browserZone(),
  })) as string;
}

/** Saves an outing and the rest of its series, writing only the words that changed, so each week keeps its own plan and
 * meeting place. Boats a coach gave a name of their own are left alone. */
export async function saveOutingSeries(
  client: SupabaseClient, id: string, d: PracticeDraft, oldTitle: string, changes: { title?: string; meetAt?: string; plan?: string },
): Promise<void> {
  const draft = { ...d, title: d.title.trim() === "" ? "Outing" : d.title };
  const first = await loadPractice(client, id);
  const later = await paged<Json>((from, to) =>
    client.from("practices").select("*, practice_squads(squad_id)").eq("series_id", first.seriesId).eq("cancelled", false)
      .gte("starts_at", iso(first.startsAt)).order("starts_at").order("id").range(from, to) as never);
  const weeks = later.map(decodePractice);
  const planned = async () =>
    (await pagedIn(client, "water_sessions", "*", "practice_id", weeks.map((w) => w.id), ["starts_at", "id"])).map(decodeWater).filter((w) => w.eventId === null);
  const write = (session: string | null, practice: string, at: { startsAt: Date; endsAt: Date }, words: { title: string; meetAt: string | null; plan: string | null }) =>
    call(client, "save_water_session", {
      p_session: session, p_title: words.title, p_starts_at: iso(at.startsAt), p_ends_at: iso(at.endsAt), p_meet_at: trimmed(words.meetAt ?? ""),
      p_plan: trimmed(words.plan ?? ""), p_practice: practice, p_event: null,
    });

  // Every week needs its water session before the name changes: without one, a session renamed from "Water" stops being an outing.
  const before = await planned();
  for (const week of weeks) {
    if (before.some((w) => w.practiceId === week.id)) continue;
    await write(null, week.id, week, { title: draft.title, meetAt: changes.meetAt ?? null, plan: changes.plan ?? null });
  }
  await updatePractice(client, id, true, draft);
  // Read again: saving the sessions moved their water sessions with them.
  const same = (title: string) => title.trim() === oldTitle.trim();
  const ids = new Set(before.filter((w) => same(w.title)).map((w) => w.id));
  for (const w of await planned()) {
    if (!ids.has(w.id) || !w.practiceId) continue;
    await write(w.id, w.practiceId, w, { title: draft.title, meetAt: changes.meetAt ?? w.meetAt ?? null, plan: changes.plan ?? w.plan ?? null });
  }
}

/** The water sessions planned for a session, without a race's. */
export async function watersOf(client: SupabaseClient, practiceId: string): Promise<WaterSession[]> {
  const rows = await pagedIn(client, "water_sessions", "*", "practice_id", [practiceId], ["starts_at", "id"]);
  return rows.map(decodeWater).filter((w) => w.eventId === null);
}

/** How many rowers have answered a session. */
export async function answerCount(client: SupabaseClient, practiceId: string): Promise<number> {
  const rows = await pagedIn(client, "attendance_responses", "practice_id, user_id, answer", "practice_id", [practiceId], ["practice_id", "user_id"]);
  return rows.filter((r) => r.answer === "going" || r.answer === "cant").length;
}

export async function cancelPractice(client: SupabaseClient, id: string, restOfSeries: boolean): Promise<void> {
  await call(client, "cancel_practice", { p_practice: id, p_rest_of_series: restOfSeries });
}

/** A plan item as it is stored: flat, with the fields it hasn't left out (Swift encodes a nil as nothing). */
function encodePlanItem(item: PlanItem): Json {
  const out: Json = { ...item };
  for (const key of Object.keys(out)) if (out[key] === null || out[key] === undefined) delete out[key];
  if (item.type === "exercise" && item.load) {
    out.load = item.load.value === null ? { kind: item.load.kind } : { kind: item.load.kind, value: item.load.value };
  }
  return out;
}

/** Sets a practice's kind, plan and rounds (decision 116), or those of it and the rest of its series. */
export async function setPracticePlan(
  client: SupabaseClient, id: string, restOfSeries: boolean, kind: PracticeKind, plan: PlanItem[], rounds: number,
): Promise<void> {
  await call(client, "set_practice_plan", {
    p_practice: id, p_rest_of_series: restOfSeries, p_kind: kind, p_plan: plan.map(encodePlanItem), p_rounds: rounds,
  });
}

/** What the iPhone's New and Edit practice save does: the practice, then a weights or mixed session's plan. A new
 * series gets the plan whole. If the plan can't be saved the practice still is, and the error says which. */
export async function savePracticeWithPlan(
  client: SupabaseClient, id: string | null, restOfSeries: boolean, d: PracticeDraft, plan: PlanItem[], rounds: number,
): Promise<string> {
  let practiceId: string;
  let planScope: boolean;
  if (id === null) {
    practiceId = await createPractice(client, d);
    planScope = true;
  } else {
    await updatePractice(client, id, restOfSeries, d);
    practiceId = id;
    planScope = restOfSeries;
  }
  if (kindHasPlan(d.kind)) {
    try {
      await setPracticePlan(client, practiceId, planScope, d.kind, plan, rounds);
    } catch (e) {
      throw new PlanNotSavedError(practiceId, toError(e).message);
    }
  }
  return practiceId;
}

// MARK: - The register

/** Saves the register: a mark for each rower given, null clearing one; a rower whose key is missing is not sent
 * (left as it is). With `previous` (the marks as they were
 * loaded) only the rowers whose mark changed are sent, and nothing is sent when none did. */
export async function setMarks(
  client: SupabaseClient, practiceId: string, marks: Record<string, RegisterMark | null>,
  previous?: Record<string, RegisterMark | null>,
): Promise<void> {
  const changed = Object.entries(marks).filter(([user, mark]) => !previous || (previous[user] ?? null) !== mark);
  if (changed.length === 0) return;
  await call(client, "set_attendance_marks", {
    p_practice: practiceId, p_marks: changed.map(([user, mark]) => ({ user_id: user, mark })),
  });
}

const MARKS: RegisterMark[] = ["present", "late", "absent", "excused"];

function decodeMark(r: Json): AttendanceMark {
  const mark = str(r, "mark") as RegisterMark;
  if (!MARKS.includes(mark)) throw new Error(`${mark} isn’t a mark.`);
  return { practiceId: str(r, "practice_id"), userId: str(r, "user_id"), mark, setBy: optStr(r.set_by), setAt: date(r, "set_at") };
}

/** The register's reads (RegisterViewModel.load), each as the iPhone makes it: the practice, practice_audiences,
 * attendance_responses, attendance_marks, attendance_mark_log, the club's rowers, the squads' names, the sessions
 * posted that day and the names of whoever last changed a mark. As on the iPhone, only the setters' names are optional. */
export async function loadRegister(client: SupabaseClient, practiceId: string): Promise<RegisterData> {
  const { data: auth, error: authError } = await client.auth.getSession();
  if (authError) throw toError(authError);
  const viewerId = auth.session?.user.id;
  if (!viewerId) throw new Error("You’re not signed in.");

  const practice = await loadPractice(client, practiceId);
  const [aud, answers, markRows, logRows, allMembers] = await Promise.all([
    audiences(client, "practice_audiences", "p_practices", "practice_id", [practiceId]),
    pagedIn(client, "attendance_responses", "practice_id, user_id, answer, reason, checked_in_at", "practice_id", [practiceId], ["practice_id", "user_id"]),
    pagedIn(client, "attendance_marks", "practice_id, user_id, mark, set_by, set_at", "practice_id", [practiceId], ["practice_id", "user_id"]),
    paged<Json>((a, b) =>
      client.from("attendance_mark_log").select("practice_id, user_id, mark, set_by, set_at").eq("practice_id", practiceId)
        .order("set_at").order("id").range(a, b) as unknown as Rows),
    loadMembers(client, practice.clubId),
  ]);
  const marks = markRows.map(decodeMark);
  const log: AttendanceMarkLogEntry[] = logRows.map(decodeMark);
  // Anyone marked before they left the squad stays on the register.
  const everyone = new Set([...(aud[practiceId] ?? []), ...marks.map((m) => m.userId)]);
  const members = allMembers.filter((m) => everyone.has(m.id));

  const logByUser = groupBy(log, (e) => e.userId);
  const setterIds = new Set<string>();
  for (const m of members) {
    const setBy = lastChange(logByUser[m.id] ?? [])?.to.setBy;
    if (setBy && setBy !== viewerId) setterIds.add(setBy);
  }
  const day = dayText(practice.startsAt);
  const [squads, postedRows, nameRows] = await Promise.all([
    practice.squadIds.length === 0 ? [] : loadSquads(client, practice.clubId),
    (async () => {
      const rows: Json[] = [];
      for (const group of chunks(members.map((m) => m.id))) {
        rows.push(...await paged<Json>((a, b) =>
          client.from("sessions").select("user_id").in("user_id", group).eq("session_date", day)
            .order("user_id").order("id").range(a, b) as unknown as Rows));
      }
      return rows;
    })(),
    // The iPhone reads the setters' names with try?: without them a line says "A coach".
    pagedIn(client, "profiles", "id, display_name", "id", [...setterIds], ["id"]).catch(() => [] as Json[]),
  ]);
  return {
    practice, viewerId, members, log, marks,
    responses: answers.map(decodePracticeResponse),
    squads,
    posted: new Set(postedRows.map((r) => str(r, "user_id"))),
    setterNames: Object.fromEntries(nameRows.map((r) => [str(r, "id"), str(r, "display_name")])),
  };
}

// MARK: - Terms

/** The club's terms, first to last (CalendarService.terms). */
export async function loadTerms(client: SupabaseClient, clubId: string): Promise<ClubTerm[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("club_terms").select("id, name, starts_on, ends_on").eq("club_id", clubId)
      .order("starts_on").order("id").range(a, b) as unknown as Rows);
  return rows.map((r) => ({ id: str(r, "id"), name: str(r, "name"), startsOn: str(r, "starts_on"), endsOn: str(r, "ends_on") }));
}

/** The club's practices starting in [from, to), cancelled ones included (CalendarService.clubPractices). */
export async function loadClubPractices(client: SupabaseClient, clubId: string, from: Date, to: Date): Promise<Practice[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("practices").select("*, practice_squads(squad_id)").eq("club_id", clubId)
      .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString())
      .order("starts_at").order("id").range(a, b) as unknown as Rows);
  return rows.map(decodePractice);
}

/** Every gym session of the club that isn't cancelled: weights and mixed. */
export async function loadGymSessions(client: SupabaseClient, clubId: string): Promise<Practice[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("practices").select("*, practice_squads(squad_id)").eq("club_id", clubId).in("kind", ["weights", "mixed"]).eq("cancelled", false)
      .order("starts_at").order("id").range(a, b) as unknown as Rows);
  return rows.map(decodePractice);
}

/** The coach's marks for these practices (CalendarService.marks(forPractices:)). */
export async function loadMarksFor(client: SupabaseClient, practiceIds: string[]): Promise<AttendanceMark[]> {
  if (practiceIds.length === 0) return [];
  return (await pagedIn(client, "attendance_marks", "practice_id, user_id, mark, set_by, set_at", "practice_id", practiceIds, ["practice_id", "user_id"])).map(decodeMark);
}

/** Makes a term, or saves changes to the one with `id`; returns its id. */
export async function saveTerm(client: SupabaseClient, id: string | null, name: string, startsOn: Date, endsOn: Date): Promise<string> {
  const data = await call(client, "save_club_term", {
    p_term: id, p_name: name.trim(), p_starts_on: dayText(startsOn), p_ends_on: dayText(endsOn),
  });
  return data as string;
}

export async function deleteTerm(client: SupabaseClient, id: string): Promise<void> {
  await call(client, "delete_club_term", { p_term: id });
}

// MARK: - Races and events

/** Makes a race or event (`id` null) or saves changes to one; returns its id. A race never ends before it starts. */
export async function saveEvent(client: SupabaseClient, id: string | null, d: EventDraft): Promise<string | null> {
  const params: Json = {
    ...(id === null ? {} : { p_event: id }),
    p_kind: d.kind,
    p_name: d.name.trim(),
    p_first_day: dayText(d.firstDay),
    p_last_day: dayText(d.lastDay < d.firstDay ? d.firstDay : d.lastDay),
    p_place: trimmed(d.place),
    p_note: trimmed(d.note),
    p_asks_availability: d.asksAvailability,
    p_squads: d.squadIds,
  };
  if (id === null) return (await call(client, "create_event", params)) as string | null;
  await call(client, "update_event", params);
  return id;
}

/** One race or event with the squads it's for (CalendarService.event). */
export async function loadEvent(client: SupabaseClient, id: string): Promise<CalendarEvent> {
  const { data, error } = await client.from("club_events").select("*, event_squads(squad_id)").eq("id", id).single();
  if (error) throw toError(error);
  return decodeEvent(data as Json);
}

/** Who one race or event is for and what each said (CalendarService.audiences(ofEvents:) and eventResponses). */
export async function loadEventAnswers(client: SupabaseClient, clubId: string, id: string): Promise<{ audience: Set<string>; responses: EventResponse[] }> {
  const [coaches, audience, rows] = await Promise.all([
    coachesNotRowing(client, clubId),
    audiences(client, "event_audiences", "p_events", "event_id", [id]),
    pagedIn(client, "event_responses", "event_id, user_id, answer, reason", "event_id", [id], ["event_id", "user_id"]),
  ]);
  const responses = rows.map(decodeEventResponse);
  return { audience: rowersOnly(audience, coaches, { [id]: responses })[id] ?? new Set(), responses };
}

export async function deleteEvent(client: SupabaseClient, id: string): Promise<void> {
  await call(client, "delete_event", { p_event: id });
}

// MARK: - The club's week

/** The club's week start for the Season screen: a database error is thrown with its message (the Calendar's own read
 * falls back to Monday); no club row means Monday. */
export async function loadWeekStart(client: SupabaseClient, clubId: string): Promise<WeekStart> {
  const { data, error } = await client.from("clubs").select("week_starts_on").eq("id", clubId).maybeSingle();
  if (error) throw toError(error);
  return (data as Json | null)?.week_starts_on === "sunday" ? "sunday" : "monday";
}

export async function setWeekStart(client: SupabaseClient, day: WeekStart): Promise<void> {
  await call(client, "set_club_week_start", { p_day: day });
}

/** The day rowers are asked which sessions they can make next week (decision 131): 1 Monday … 7 Sunday, 0 for never;
 * undefined before the database has the setting. */
export async function loadAvailabilityDay(client: SupabaseClient, clubId: string): Promise<number | undefined> {
  const { data, error } = await client.from("clubs").select("availability_day").eq("id", clubId).maybeSingle();
  if (error || !data) return undefined;
  const day = (data as Json).availability_day;
  return typeof day === "number" ? day : day === null ? 0 : undefined;
}

export async function setAvailabilityDay(client: SupabaseClient, day: number): Promise<void> {
  await call(client, "set_club_availability_day", { p_day: day === 0 ? null : day });
}
