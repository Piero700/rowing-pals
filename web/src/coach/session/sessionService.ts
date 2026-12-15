// Reading and writing the session page (decision 130; docs/migrations/2026-12-15-web-phase-2.sql). Writes go through the
// database's functions; a database error is thrown as an Error carrying the database's own message.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  audiences, call, coachesNotRowing, decodePracticeResponse, decodeWorkout, loadMembers, loadPractice, loadSquads, optStr, paged, pagedIn, rowersOnly, str,
  toError, watersOf, weekStartOf, type Json,
} from "../calendar/calendarService";
import { loadNotepad, savePage } from "../notepad/notepadService";
import { dayText } from "../rules/calendarRules";
import type { CoachWorkout, PracticeAnswer } from "../rules/calendarTypes";
import { ergsIn, type SessionAnswer, type SessionData } from "./sessionModel";

/** A practice's erg sessions and the others set on its day. */
async function workoutsAround(client: SupabaseClient, clubId: string, practiceId: string, day: string): Promise<CoachWorkout[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("coach_workouts").select("*, coach_workout_targets(squad_id, user_id)").eq("club_id", clubId)
      .or(`practice_id.eq.${practiceId},workout_date.eq.${day}`).order("workout_date").order("id").range(a, b) as never);
  return rows.map(decodeWorkout);
}

export async function loadSession(client: SupabaseClient, practiceId: string): Promise<SessionData> {
  const practice = await loadPractice(client, practiceId);
  const { clubId } = practice;
  const [invited, notRowing, answers, reminded, members, squads, waters, workouts, weekStartsOn] = await Promise.all([
    audiences(client, "practice_audiences", "p_practices", "practice_id", [practiceId]),
    coachesNotRowing(client, clubId),
    pagedIn(client, "attendance_responses", "practice_id, user_id, answer, reason, checked_in_at, answered_by", "practice_id", [practiceId], ["practice_id", "user_id"]),
    // When someone was reminded is extra to who is coming.
    pagedIn(client, "practice_reminders", "practice_id, user_id, reminded_at", "practice_id", [practiceId], ["practice_id", "user_id"]).catch(() => [] as Json[]),
    loadMembers(client, clubId),
    loadSquads(client, clubId),
    watersOf(client, practiceId),
    workoutsAround(client, clubId, practiceId, dayText(practice.startsAt)),
    weekStartOf(client, clubId),
  ]);
  const responses = answers.map((r): SessionAnswer => ({ ...decodePracticeResponse(r), answeredBy: optStr(r.answered_by) }));
  const names = squads.filter((s) => practice.squadIds.includes(s.id)).map((s) => s.name);
  return {
    practice, responses, members, waters, weekStartsOn,
    audience: rowersOnly(invited, notRowing, { [practiceId]: responses })[practiceId] ?? new Set(),
    reminders: new Map(reminded.map((r) => [str(r, "user_id"), new Date(str(r, "reminded_at"))])),
    squadText: practice.squadIds.length === 0 ? "Whole club" : names.length === 0 ? "Squads" : names.join(", "),
    ergs: ergsIn(practice, workouts),
  };
}

/** A coach's answer for a rower, until the session starts; null takes the answer away. */
export async function answerFor(client: SupabaseClient, practiceId: string, userId: string, answer: PracticeAnswer | null, reason: string): Promise<void> {
  await call(client, "coach_respond_practice", {
    p_practice: practiceId, p_user: userId, p_answer: answer, p_reason: answer === "cant" && reason.trim() !== "" ? reason.trim() : null,
  });
}

/** Notes that these rowers were reminded just now. */
export async function logReminder(client: SupabaseClient, practiceId: string, userIds: string[]): Promise<void> {
  await call(client, "log_reminder", { p_practice: practiceId, p_users: userIds });
}

// MARK: - The shared note

export interface NoteVersion {
  text: string;
  /** The database's own time for this version, exactly as it gave it; null before anyone has written. */
  stamp: string | null;
  by: string | null;
}

/** Where a session's shared note is kept. A save names the version it started from: if a coach has saved since, nothing is
 * written and the newer version comes back. */
export interface NoteStore {
  load: () => Promise<NoteVersion>;
  save: (text: string, base: NoteVersion) => Promise<{ saved: boolean; version: NoteVersion }>;
}

/** An outing's, gym session's or plain session's note. */
export const practiceNote = (client: SupabaseClient, practiceId: string): NoteStore => ({
  load: async () => {
    const { data, error } = await client.from("session_notes").select("text, updated_by, updated_at").eq("practice_id", practiceId);
    if (error) throw toError(error);
    const row = ((data ?? []) as Json[])[0];
    return row ? { text: optStr(row.text) ?? "", stamp: optStr(row.updated_at), by: optStr(row.updated_by) } : { text: "", stamp: null, by: null };
  },
  save: async (text, base) => {
    const r = (await call(client, "save_session_note", { p_practice: practiceId, p_text: text, p_base: base.stamp })) as Json;
    return { saved: r.saved === true, version: { text: optStr(r.text) ?? "", stamp: optStr(r.updated_at), by: optStr(r.updated_by) } };
  },
});

/** Who last wrote each session's note, for those that have one. */
export async function noteWriters(client: SupabaseClient, practiceIds: string[]): Promise<Map<string, string>> {
  if (practiceIds.length === 0) return new Map();
  const rows = await pagedIn(client, "session_notes", "practice_id, text, updated_by", "practice_id", practiceIds, ["practice_id"]);
  return new Map(rows.flatMap((r) => (typeof r.updated_by === "string" && String(r.text ?? "").trim() !== "" ? [[str(r, "practice_id"), r.updated_by] as const] : [])));
}

/** An erg session's note is its notepad's Notes. The notepad saves as a whole page, so it is read again first: the rest of
 * the page is kept as it is now, and a note changed since is not written over. */
export const notepadNote = (client: SupabaseClient, workoutId: string): NoteStore => {
  const version = (text: string): NoteVersion => ({ text, stamp: null, by: null });
  return {
    load: async () => version((await loadNotepad(client, workoutId))?.notes ?? ""),
    save: async (text, base) => {
      const page = await loadNotepad(client, workoutId);
      const now = page?.notes ?? "";
      if (now !== base.text) return { saved: false, version: version(now) };
      await savePage(client, workoutId, page?.blocks ?? [], text, page?.rowerOrder ?? []);
      return { saved: true, version: version(text) };
    },
  };
};

// MARK: - Notes about rowers

export interface RowerNote {
  id: string;
  rowerId: string;
  authorId: string | null;
  text: string;
  createdAt: Date;
}

export type NoteSource = { practiceId: string | null; workoutId: string | null };

const rowerNote = (r: Json): RowerNote => ({
  id: str(r, "id"), rowerId: str(r, "rower_id"), authorId: optStr(r.author_id), text: str(r, "text"), createdAt: new Date(str(r, "created_at")),
});

/** A note on its rower's page: also which session it was written from, if any. */
export interface NoteAbout extends RowerNote {
  source: NoteSource;
}

/** Every coach's notes about one rower, newest first. A coach asking about themself gets none: the database keeps them back. */
export async function loadNotesAbout(client: SupabaseClient, rowerId: string): Promise<NoteAbout[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("rower_notes").select("id, rower_id, author_id, text, created_at, practice_id, workout_id").eq("rower_id", rowerId)
      .order("created_at", { ascending: false }).order("id").range(a, b) as never);
  return rows.map((r) => ({ ...rowerNote(r), source: { practiceId: optStr(r.practice_id), workoutId: optStr(r.workout_id) } }));
}

/** The notes about rowers written from this session, oldest first. Coaches never get ones about themselves. */
export async function loadRowerNotes(client: SupabaseClient, source: NoteSource): Promise<RowerNote[]> {
  const wheres = [source.practiceId && `practice_id.eq.${source.practiceId}`, source.workoutId && `workout_id.eq.${source.workoutId}`].filter(Boolean).join(",");
  if (wheres === "") return [];
  const rows = await paged<Json>((a, b) =>
    client.from("rower_notes").select("id, rower_id, author_id, text, created_at").or(wheres).order("created_at").order("id").range(a, b) as never);
  return rows.map(rowerNote);
}

export async function addRowerNote(client: SupabaseClient, rowerId: string, text: string, source: NoteSource): Promise<void> {
  await call(client, "add_rower_note", { p_rower: rowerId, p_text: text, p_practice: source.practiceId, p_workout: source.workoutId });
}
export async function updateRowerNote(client: SupabaseClient, id: string, text: string): Promise<void> {
  await call(client, "update_rower_note", { p_note: id, p_text: text });
}
export async function deleteRowerNote(client: SupabaseClient, id: string): Promise<void> {
  await call(client, "delete_rower_note", { p_note: id });
}
