// Port of Core/Services/WorkoutService.swift: set land workouts. Every write is the database function the iPhone calls,
// with its parameter names; a database error is thrown as an Error carrying the database's own message. Reads reuse the
// calendar's workout decoder and the roster's linked-session decoder, so no screen reads the same table two ways.
import type { SupabaseClient } from "@supabase/supabase-js";
import { audiences, browserZone, call, decodeWorkout, paged, pagedIn, str, toError, type Json } from "../calendar/calendarService";
import { dayText } from "../rules/calendarRules";
import type { CoachWorkout, WorkoutAudience, WorkoutPiece } from "../rules/calendarTypes";
import { linkedColumns, linkedSegment, type LinkedSession } from "../rowers/rowersService";

export type { LinkedSession } from "../rowers/rowersService";

/** What a coach fills in on New workout (WorkoutService.Draft). */
export interface WorkoutDraft {
  title: string;
  /** A local day. */
  date: Date;
  /** "HH:mm", or null for no set time. */
  startTime: string | null;
  description: string;
  /** "UT2" … "AN"; ignored on a test day, which is always AN. */
  zone: string | null;
  /** A standard test's key or "club:<id>" on a test day. */
  testKey: string | null;
  pieces: WorkoutPiece[];
  audience: WorkoutAudience;
  squadIds: string[];
  rowerIds: string[];
}

/** A piece as stored: nothing but the keys the iPhone's encoder writes, an unset rest, rate or split left out. */
export function encodePiece(piece: WorkoutPiece): Json {
  const out: Json = { kind: piece.kind, value: piece.value, reps: piece.reps };
  if (piece.restMs !== null) out.rest_ms = piece.restMs;
  if (piece.rateMin !== null) out.rate_min = piece.rateMin;
  if (piece.rateMax !== null) out.rate_max = piece.rateMax;
  if (piece.splitMs !== null) out.split_ms = piece.splitMs;
  return out;
}

/** The erg session itself, as `save_erg_session` takes it. Every key is sent, so an empty choice is null, never missing. */
function params(draft: WorkoutDraft): Json {
  if (draft.startTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.startTime)) {
    throw new Error(`The start time must be written HH:mm, not "${draft.startTime}".`);
  }
  const description = draft.description.trim();
  return {
    p_title: draft.title.trim(),
    p_date: dayText(draft.date),
    p_start_time: draft.startTime,
    p_description: description === "" ? null : description,
    p_zone: draft.testKey === null ? draft.zone : "AN",
    p_test_key: draft.testKey,
    p_pieces: draft.pieces.map(encodePiece),
    p_audience: draft.audience,
    p_squads: draft.audience === "squads" ? draft.squadIds : [],
    p_rowers: draft.audience === "rowers" ? draft.rowerIds : [],
  };
}

/** Whether a session asks rowers if they can come, and what the session needs when it does (decision 130). */
export interface AskDraft {
  ask: boolean;
  minutes: number;
  place: string;
  remind: boolean;
}

/** Sets an erg session, or saves changes to one (`save_erg_session`); returns its id. A new one alerts nobody. One that
 * asks gets a session rowers answer; turning that off takes the answers with it. An edit keeps the zone it was set in. */
export async function saveErgSession(client: SupabaseClient, id: string | null, draft: WorkoutDraft, ask: AskDraft, timeZone: string | null = null): Promise<string> {
  const place = ask.place.trim();
  return (await call(client, "save_erg_session", {
    p_workout: id, ...params(draft), p_ask: ask.ask, p_minutes: ask.minutes, p_place: place === "" ? null : place,
    p_remind: ask.remind, p_time_zone: timeZone ?? browserZone(),
  })) as string;
}

export async function deleteWorkout(client: SupabaseClient, workoutId: string): Promise<void> {
  await call(client, "delete_workout", { p_workout: workoutId });
}

// MARK: - The coach's side

const columns = "*, coach_workout_targets(squad_id, user_id)";

/** Every workout of the club, newest day first. */
export async function clubWorkouts(client: SupabaseClient, clubId: string): Promise<CoachWorkout[]> {
  const rows = await paged<Json>((from, to) =>
    client.from("coach_workouts").select(columns).eq("club_id", clubId)
      .order("workout_date", { ascending: false }).order("id").range(from, to) as never);
  return rows.map(decodeWorkout);
}

export async function loadWorkout(client: SupabaseClient, id: string): Promise<CoachWorkout> {
  const { data, error } = await client.from("coach_workouts").select(columns).eq("id", id).single();
  if (error) throw toError(error);
  return decodeWorkout(data as Json);
}

/** Who each workout is for: every rowing member it reaches, from `workout_audiences`. */
export async function workoutAudiences(client: SupabaseClient, workoutIds: string[]): Promise<Map<string, Set<string>>> {
  return new Map(Object.entries(await audiences(client, "workout_audiences", "p_workouts", "workout_id", workoutIds)));
}

/** Who each workout is for without the coaches who don't row (decision 129), keeping one who was chosen by name, or who
 *  `took` part: posted for it or was given a score. */
export function rowingAudience(
  workout: CoachWorkout, audience: ReadonlySet<string>, coaches: ReadonlySet<string>, took: Iterable<string>,
): Set<string> {
  const kept = new Set([...took, ...(workout.rowerIds ?? [])]);
  return new Set([...audience].filter((id) => !coaches.has(id) || kept.has(id)));
}

/** Every session linked to these workouts, with its pieces. */
export async function linkedSessions(client: SupabaseClient, workoutIds: string[]): Promise<LinkedSession[]> {
  const rows = await pagedIn(client, "sessions", linkedColumns, "workout_id", workoutIds, ["id"]);
  return rows.map((row) => {
    const day = typeof row.session_date === "string" ? row.session_date : "";
    const segments = Array.isArray(row.segments) ? (row.segments as Json[]) : [];
    return { userId: str(row, "user_id"), workoutId: str(row, "workout_id"), segments: segments.map((s) => linkedSegment(day, s)) };
  });
}
