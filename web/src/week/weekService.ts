import type { SupabaseClient } from "@supabase/supabase-js";
import type { WeekStart } from "../rules/calendar";
import { weekRange } from "../rules/calendar";
import type { EventAnswer, MyEventRow, MyPracticeRow, PracticeAnswer, WeekData, WeekEvent, WeekPractice, WeekWater, WeekWorkout } from "./buildWeek";
import { crewQuestion } from "../rules/crewAsk";
import { loadLiveAnnouncements } from "./liveAnnouncements";
import { loadComing } from "./coming";
import { loadCoxBoats } from "./coxBoats";
import { otherBoats, waterDetail } from "./waterDetail";

const pad = (n: number) => String(n).padStart(2, "0");
const dayText = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type Row = Record<string, unknown>;

/** The club's week start, the rower's practices and events in the week, and their own answers. */
export async function load(client: SupabaseClient, which: "this" | "next", today: Date = new Date()): Promise<WeekData & { startsOn: WeekStart }> {
  const session = await client.auth.getSession();
  if (session.error) throw session.error;
  const userId = session.data.session?.user.id;
  if (!userId) throw new Error("Not signed in.");

  const profile = await client.from("profiles").select("club_id, side").eq("id", userId).single();
  if (profile.error) throw profile.error;
  const isCox = profile.data.side === "cox";
  const onlyMine = isCox && loadCoxBoats() === "mine";
  let startsOn: WeekStart = "monday";
  if (profile.data.club_id) {
    const club = await client.from("clubs").select("week_starts_on").eq("id", profile.data.club_id).single();
    if (!club.error && club.data.week_starts_on === "sunday") startsOn = "sunday";
  }

  const { from, to } = weekRange(which, today, startsOn);
  const lastDay = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1);
  const [practiceRes, eventRes, workoutRes, waterRes] = await Promise.all([
    client.rpc("my_practices", { p_from: from.toISOString(), p_to: to.toISOString() }),
    client.rpc("my_events", { p_from: dayText(from) }),
    client.rpc("my_workouts", { p_from: dayText(from), p_to: dayText(lastDay) }),
    // The database shows coaches and admins the club's water sessions, and a rower the ones they're seated in.
    client.from("water_sessions").select("id, title, starts_at, ends_at, practice_id")
      .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"),
  ]);
  if (practiceRes.error) throw practiceRes.error;
  if (eventRes.error) throw eventRes.error;
  if (workoutRes.error) throw workoutRes.error;

  const workouts: WeekWorkout[] = ((workoutRes.data ?? []) as Row[]).map((r) => {
    const day = r.workout_date as string;
    const time = (r.start_time as string | null) ?? null;
    const [y, m, d] = day.split("-").map(Number);
    const [hh, mm] = (time ?? "").split(":").map(Number);
    return {
      id: r.id as string,
      title: r.title as string,
      day,
      startsAt: time && !Number.isNaN(hh) && !Number.isNaN(mm) ? new Date(y, m - 1, d, hh, mm) : null,
    };
  });

  // Like the app, water sessions never stop the rest of the week from showing.
  let water: WeekWater[] = [];
  const sessions = waterRes.error ? [] : ((waterRes.data ?? []) as Row[]);
  if (sessions.length > 0) {
    const boatsRes = await client.from("session_boats").select("session_id, name, boat_type, sent_at, session_boat_seats(seat, user_id)")
      .in("session_id", sessions.map((s) => s.id as string)).order("position");
    const boats = boatsRes.error ? [] : ((boatsRes.data ?? []) as Row[]);
    water = sessions.flatMap((s) => {
      const all = boats.filter((b) => b.session_id === s.id).map((b) => ({
        name: b.name as string,
        sent: b.sent_at !== null,
        boatType: b.boat_type as string,
        seats: ((b.session_boat_seats ?? []) as Row[]).map((seat) => ({ seat: seat.seat as number, userId: seat.user_id as string })),
      }));
      const inSession = onlyMine ? all.filter((b) => b.seats.some((seat) => seat.userId === userId)) : all;
      if (onlyMine && inSession.length === 0) return [];
      return [{
        id: s.id as string,
        title: s.title as string,
        startsAt: new Date(s.starts_at as string),
        endsAt: new Date(s.ends_at as string),
        practiceId: (s.practice_id as string | null) ?? null,
        detail: waterDetail(inSession, userId),
        others: isCox ? otherBoats(inSession, userId) : null,
      }];
    });
  }

  const practices: WeekPractice[] = ((practiceRes.data ?? []) as Row[]).map((r) => ({
    id: r.id as string,
    title: (r.title as string | null) ?? null,
    place: (r.place as string | null) ?? null,
    startsAt: new Date(r.starts_at as string),
    endsAt: new Date(r.ends_at as string),
    cancelled: r.cancelled === true,
  }));
  const lastKey = dayText(new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1));
  const allEvents: WeekEvent[] = ((eventRes.data ?? []) as Row[])
    .map((r) => ({
      id: r.id as string,
      name: r.name as string,
      firstDay: r.first_day as string,
      lastDay: r.last_day as string,
      place: (r.place as string | null) ?? null,
      note: (r.note as string | null) ?? null,
      asksAvailability: r.asks_availability !== false,
      isRace: r.kind === "race",
    }));
  // my_events returns everything ending on or after the start: those overlapping the week, and the races after next week.
  const events = allEvents.filter((e) => e.firstDay <= lastKey);
  const afterNextWeek = dayText(weekRange("next", today, startsOn).to);
  const comingUp = allEvents.filter((e) => e.asksAvailability && e.firstDay >= afterNextWeek)
    .sort((a, b) => a.firstDay.localeCompare(b.firstDay) || a.name.localeCompare(b.name));
  const [coming, announcements] = await Promise.all([
    loadComing(client, practices.map((p) => p.id)),
    profile.data.club_id ? loadLiveAnnouncements(client, profile.data.club_id as string, today) : [],
  ]);

  const myAnswers: Record<string, MyPracticeRow> = {};
  if (practices.length > 0) {
    const res = await client
      .from("attendance_responses")
      .select("practice_id, answer, reason, checked_in_at")
      .eq("user_id", userId)
      .in("practice_id", practices.map((p) => p.id));
    if (res.error) throw res.error;
    for (const r of (res.data ?? []) as Row[]) {
      myAnswers[r.practice_id as string] = {
        answer: (r.answer as PracticeAnswer | null) ?? null,
        reason: (r.reason as string | null) ?? null,
        checkedInAt: r.checked_in_at ? new Date(r.checked_in_at as string) : null,
      };
    }
  }
  // A coach asking them for a crew (decision 131); none before the database has the requests. The newest one shows.
  const crewQuestions: Record<string, string> = {};
  if (practices.length > 0) {
    const res = await client.from("crew_requests").select("practice_id, boat_type, crew_request_rowers!inner(user_id)")
      .eq("crew_request_rowers.user_id", userId).in("practice_id", practices.map((p) => p.id)).order("asked_at");
    for (const r of (res.error ? [] : (res.data ?? [])) as Row[]) {
      const practice = practices.find((p) => p.id === r.practice_id);
      if (practice) crewQuestions[practice.id] = crewQuestion(r.boat_type as string, practice.startsAt, today);
    }
  }
  const myEventAnswers: Record<string, MyEventRow> = {};
  const asked = [...events, ...comingUp];
  if (asked.length > 0) {
    const res = await client
      .from("event_responses")
      .select("event_id, answer, reason")
      .eq("user_id", userId)
      .in("event_id", asked.map((e) => e.id));
    if (res.error) throw res.error;
    for (const r of (res.data ?? []) as Row[]) {
      myEventAnswers[r.event_id as string] = {
        answer: (r.answer as EventAnswer | null) ?? null,
        reason: (r.reason as string | null) ?? null,
      };
    }
  }
  return { from, to, practices, events, myAnswers, myEventAnswers, crewQuestions, workouts, water, startsOn, announcements, comingUp, coming: coming ?? {}, keepsNotes: coming !== null };
}

const clean = (reason?: string) => (reason?.trim() ? reason.trim() : null);

/** The session moved to another day after the page was read. */
export class MovedError extends Error {}

/** Available or Can't (each with an optional note), or null to clear. `seen` is the start the rower answered for: an answer
 * for one day is never counted for another (decision 133). */
export async function respond(client: SupabaseClient, practiceId: string, answer: PracticeAnswer | null, reason: string | undefined, seen: Date): Promise<void> {
  const [y, m, d] = [seen.getFullYear(), seen.getMonth(), seen.getDate()];
  const there = await client.rpc("my_practices", { p_from: new Date(y, m, d).toISOString(), p_to: new Date(y, m, d + 1).toISOString() });
  if (there.error) throw there.error;
  if (!((there.data ?? []) as Row[]).some((r) => r.id === practiceId)) throw new MovedError();
  const { error } = await client.rpc("respond_practice", { p_practice: practiceId, p_answer: answer, p_reason: clean(reason) });
  if (error) throw error;
}

export async function checkIn(client: SupabaseClient, practiceId: string): Promise<void> {
  const { error } = await client.rpc("check_in_practice", { p_practice: practiceId });
  if (error) throw error;
}

/** "Can you race?": yes, no, or null to clear. */
export async function respondEvent(client: SupabaseClient, eventId: string, answer: EventAnswer | null, reason?: string): Promise<void> {
  const { error } = await client.rpc("respond_event", { p_event: eventId, p_answer: answer, p_reason: clean(reason) });
  if (error) throw error;
}
