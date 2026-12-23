import { boatsOfSessions, sessionById, type SessionBoat } from "@web/coach/boats/boatService";
import { decodeWater, type Json } from "@web/coach/calendar/calendarService";
import { addDays, monthWeeks, weekStart } from "@web/coach/rules/calendarRules";
import { markAttended, markCounted, type ClubEvent, type CoachWorkout, type Practice, type PracticeAnswer, type RegisterMark, type WaterSession, type WeekStart } from "@web/coach/rules/calendarTypes";
import { planColumns } from "@web/coach/rules/planRules";
import { crewQuestion } from "@web/rules/crewAsk";
import { isoDay } from "@/lib/dates";
import { waterScope } from "@/lib/prefs";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer, type Viewer } from "@/lib/viewer";

export type Answered = { answer: PracticeAnswer; reason: string | null };
export type CalendarEvent = ClubEvent & { place: string | null; note: string | null; asksAvailability: boolean; squadIds: string[] };
export type SetWorkout = Pick<CoachWorkout, "id" | "title" | "workoutDate" | "startTime">;
export type WaterItem = { session: WaterSession; mine: SessionBoat | null; mySeat: number | null; boatCount: number; others: string[] };
export type Mark = { mark: RegisterMark; setBy: string | null; setAt: Date };
export type CalendarData = {
  viewer: Viewer; startsOn: WeekStart;
  /** What these cover: from local midnight of the first day up to, not including, the last. */
  from: Date; to: Date;
  practices: Practice[]; workouts: SetWorkout[]; events: CalendarEvent[]; water: WaterItem[];
  /** The rower's own answers, to sessions and to races, by id. */
  answers: Record<string, Answered>;
  marks: Record<string, RegisterMark>;
};

const words = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);

function practiceOf(row: Json): Practice {
  return {
    id: String(row.id), clubId: String(row.club_id), seriesId: words(row.series_id), startsAt: new Date(String(row.starts_at)), endsAt: new Date(String(row.ends_at)),
    title: words(row.title), place: words(row.place), remind: row.remind !== false, cancelled: row.cancelled === true, createdBy: words(row.created_by), squadIds: [], ...planColumns(row),
  };
}
function eventOf(row: Json): CalendarEvent {
  const squads = Array.isArray(row.event_squads) ? (row.event_squads as Json[]) : [];
  return {
    id: String(row.id), clubId: String(row.club_id), kind: row.kind === "race" ? "race" : "event", name: String(row.name), firstDay: String(row.first_day), lastDay: String(row.last_day),
    place: words(row.place), note: words(row.note), asksAvailability: row.asks_availability !== false, squadIds: squads.map((squad) => String(squad.squad_id)),
  };
}
const eventAnswer = (row: Json): Answered | null => (row.answer === "yes" || row.answer === "no" ? { answer: row.answer === "yes" ? "going" : "cant", reason: words(row.reason) } : null);
const practiceAnswer = (row: Json): Answered | null => (row.answer === "going" || row.answer === "cant" ? { answer: row.answer, reason: words(row.reason) } : null);

export const titleOf = (practice: Pick<Practice, "title">): string => practice.title ?? "Practice";
export const markName: Record<RegisterMark, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" };
export const markMeans = (mark: RegisterMark): string | null => (markCounted(mark) ? (markAttended(mark) ? "Counts" : "Missed") : null);

async function clubWeekStart(viewer: Viewer): Promise<WeekStart> {
  if (!viewer.clubId) return "monday";
  const { data } = await getSupabase().from("clubs").select("week_starts_on").eq("id", viewer.clubId).maybeSingle();
  return data?.week_starts_on === "sunday" ? "sunday" : "monday";
}

export const mayChooseScope = (viewer: Viewer) => viewer.isCoach || viewer.clubRole !== "member";
/** Coaches, admins and coxes may ask for the whole club's boats; everyone else is sent only the ones they sit in. */
export const onlyMyBoats = (viewer: Viewer): boolean => (mayChooseScope(viewer) || viewer.side === "cox" ? waterScope.get() === "mine" : true);

async function loadWater(viewer: Viewer, from: Date, to: Date): Promise<WaterItem[]> {
  const client = getSupabase();
  const rows = rowsOf<Json[]>(await client.from("water_sessions").select().gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"));
  const sessions = rows.map(decodeWater);
  const boats = await boatsOfSessions(client, sessions.map((session) => session.id));
  const seatIn = (boat: SessionBoat) => boat.seats.find((seat) => seat.userId === viewer.userId)?.seat ?? null;
  const onlyMine = onlyMyBoats(viewer);
  return sessions.flatMap((session) => {
    const inSession = boats.filter((boat) => boat.sessionId === session.id);
    const mine = inSession.find((boat) => seatIn(boat) !== null && (!onlyMine || boat.sentAt !== null)) ?? null;
    if (onlyMine && !mine) return [];
    const others = viewer.side === "cox" && !onlyMine ? inSession.filter((boat) => boat.sentAt !== null && boat !== mine).map((boat) => boat.name) : [];
    return [{ session, mine, mySeat: mine && seatIn(mine), boatCount: onlyMine ? 0 : inSession.length, others }];
  });
}

/** Everything on the rower's Calendar for a month, always with this week and next, which the banner counts. */
export async function loadCalendar(month: Date): Promise<CalendarData> {
  const client = getSupabase();
  const viewer = await currentViewer();
  const startsOn = await clubWeekStart(viewer);
  const thisWeek = weekStart(new Date(), startsOn);
  const weeks = monthWeeks(month, startsOn);
  const from = new Date(Math.min(weeks[0][0].getTime(), thisWeek.getTime()));
  const to = new Date(Math.max(addDays(weeks[weeks.length - 1][6], 1).getTime(), addDays(thisWeek, 14).getTime()));
  const [practiceRows, workoutRows, eventRows, water] = await Promise.all([
    client.rpc("my_practices", { p_from: from.toISOString(), p_to: to.toISOString() }).then((answer) => rowsOf<Json[]>(answer)),
    client.rpc("my_workouts", { p_from: isoDay(from), p_to: isoDay(addDays(to, -1)) }).then((answer) => rowsOf<Json[]>(answer)),
    client.rpc("my_events", { p_from: isoDay(from) }).then((answer) => rowsOf<Json[]>(answer)),
    // Boats are an extra: without them the rest of the month still shows.
    loadWater(viewer, from, to).catch(() => []),
  ]);
  const practices = practiceRows.map(practiceOf).filter((practice) => !practice.cancelled).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const events = eventRows.map(eventOf).sort((a, b) => a.firstDay.localeCompare(b.firstDay) || a.name.localeCompare(b.name));
  const ids = practices.map((practice) => practice.id);
  const started = practices.filter((practice) => practice.startsAt < new Date()).map((practice) => practice.id);
  const own = async (table: string, columns: string, key: string, values: string[]) => (values.length ? rowsOf<Json[]>(await client.from(table).select(columns).eq("user_id", viewer.userId).in(key, values)) : []);
  const [answerRows, eventAnswers, markRows] = await Promise.all([
    own("attendance_responses", "practice_id, answer, reason", "practice_id", ids),
    own("event_responses", "event_id, answer, reason", "event_id", events.map((event) => event.id)),
    own("attendance_marks", "practice_id, mark", "practice_id", started).catch(() => []),
  ]);
  const answers: Record<string, Answered> = {};
  for (const row of answerRows) {
    const answer = practiceAnswer(row);
    if (answer) answers[String(row.practice_id)] = answer;
  }
  for (const row of eventAnswers) {
    const answer = eventAnswer(row);
    if (answer) answers[String(row.event_id)] = answer;
  }
  return {
    viewer, startsOn, from, to, practices, events, water, answers,
    workouts: workoutRows.map((row) => ({ id: String(row.id), title: String(row.title), workoutDate: String(row.workout_date), startTime: words(row.start_time) })),
    marks: Object.fromEntries(markRows.map((row) => [String(row.practice_id), row.mark as RegisterMark])),
  };
}

async function namesOf(ids: Iterable<string | null>): Promise<Map<string, string>> {
  const wanted = [...new Set([...ids].filter((id): id is string => id !== null))];
  if (wanted.length === 0) return new Map();
  const { data } = await getSupabase().from("profiles").select("id, display_name").in("id", wanted);
  return new Map((data ?? []).map((row) => [row.id as string, row.display_name as string]));
}

export type PracticePage = {
  practice: Practice; answer: Answered | null; checkedInAt: Date | null; setBy: string | null; crewQuestion: string | null;
  mark: (Mark & { by: string | null; isFromLastPractice: boolean }) | null;
};

/** One practice, for the rower it's set for. */
export async function loadPractice(id: string): Promise<PracticePage> {
  const client = getSupabase();
  const { userId } = await currentViewer();
  const practice = practiceOf(rowsOf<Json>(await client.from("practices").select().eq("id", id).single()));
  const markOf = async (practiceId: string): Promise<Mark | null> => {
    const row = rowsOf<Json | null>(await client.from("attendance_marks").select("mark, set_by, set_at").eq("practice_id", practiceId).eq("user_id", userId).maybeSingle());
    return row ? { mark: row.mark as RegisterMark, setBy: words(row.set_by), setAt: new Date(String(row.set_at)) } : null;
  };
  const [response, request, own] = await Promise.all([
    client.from("attendance_responses").select("answer, reason, checked_in_at").eq("practice_id", id).eq("user_id", userId).maybeSingle().then((answer) => rowsOf<Json | null>(answer)),
    // A coach asking for a crew is an extra too.
    client.from("crew_requests").select("boat_type, crew_request_rowers!inner(user_id)").eq("practice_id", id).eq("crew_request_rowers.user_id", userId).order("asked_at", { ascending: false }).limit(1),
    markOf(id),
  ]);
  let mark = own;
  if (!mark && practice.seriesId) {
    const before = rowsOf<Json[]>(await client.from("practices").select("id").eq("series_id", practice.seriesId).lt("starts_at", practice.startsAt.toISOString()).order("starts_at", { ascending: false }).limit(1));
    if (before[0]) mark = await markOf(String(before[0].id));
  }
  const names = await namesOf([practice.createdBy, mark?.setBy ?? null]);
  const boat = (request.data as Json[] | null)?.[0]?.boat_type;
  return {
    practice, answer: response && practiceAnswer(response), checkedInAt: response?.checked_in_at ? new Date(String(response.checked_in_at)) : null,
    setBy: (practice.createdBy && names.get(practice.createdBy)) || null,
    crewQuestion: typeof boat === "string" ? crewQuestion(boat, practice.startsAt, new Date()) : null,
    mark: mark && { ...mark, by: (mark.setBy && names.get(mark.setBy)) || null, isFromLastPractice: !own },
  };
}

export async function loadEvent(id: string): Promise<{ event: CalendarEvent; answer: Answered | null; forWhom: string }> {
  const client = getSupabase();
  const { userId } = await currentViewer();
  const event = eventOf(rowsOf<Json>(await client.from("club_events").select("*, event_squads(squad_id)").eq("id", id).single()));
  const [response, squads] = await Promise.all([
    client.from("event_responses").select("answer, reason").eq("event_id", id).eq("user_id", userId).maybeSingle().then((answer) => rowsOf<Json | null>(answer)),
    event.squadIds.length ? client.from("squads").select("name").in("id", event.squadIds).order("name") : null,
  ]);
  const names = ((squads?.data ?? []) as Json[]).map((row) => String(row.name)).join(", ");
  return { event, answer: response && eventAnswer(response), forWhom: event.squadIds.length ? names || "Squads" : "Whole club" };
}

export type WaterPage = { session: WaterSession; setBy: string | null; myId: string; mine: SessionBoat[]; others: SessionBoat[]; names: Map<string, string> };

export async function loadWaterSession(id: string): Promise<WaterPage> {
  const client = getSupabase();
  const viewer = await currentViewer();
  const [session, boats] = await Promise.all([sessionById(client, id), boatsOfSessions(client, [id])]);
  const names = await namesOf([session.createdBy, ...boats.flatMap((boat) => boat.seats.map((seat) => seat.userId))]);
  const isMine = (boat: SessionBoat) => boat.seats.some((seat) => seat.userId === viewer.userId);
  // A cox who chose Only my boat; coaches and admins always see the whole session once it's open.
  const hidesOthers = viewer.side === "cox" && !mayChooseScope(viewer) && waterScope.get() === "mine";
  return { session, setBy: (session.createdBy && names.get(session.createdBy)) || null, myId: viewer.userId, names, mine: boats.filter(isMine), others: hidesOthers ? [] : boats.filter((boat) => !isMine(boat)) };
}

export async function answerEvent(id: string, answer: PracticeAnswer, reason: string | null): Promise<void> {
  const { error } = await getSupabase().rpc("respond_event", { p_event: id, p_answer: answer === "going" ? "yes" : "no", p_reason: reason?.trim() || null });
  if (error) throw error;
}
