// Port of Core/Services/NotepadService.swift (decision 96; docs/migrations/2026-11-05-coach-notepad*.sql). Every coach in the
// workout's club reads and edits its page; rowers can't read it. Writes go through the server's functions, with the
// iPhone's parameter names: the page as a whole (`save_notepad`), each score on its own (`save_notepad_score`,
// `delete_notepad_score`), so two coaches typing different boxes never overwrite each other. A database error is thrown as
// an Error carrying the database's own message.
import type { SupabaseClient } from "@supabase/supabase-js";
import { call, paged, pagedIn, str, toError, type Json } from "../calendar/calendarService";
import { decodeBlock, encodeBlock, type CoachNotepad, type NotepadBlock, type NotepadScore } from "../rules/notepadRules";

const pageColumns = "workout_id, club_id, blocks, notes, rower_order, updated_by";
const scoreColumns = "workout_id, user_id, piece_index, split_ms, time_ms, distance_m, rate, sat_out, source, updated_by";

const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

export function decodeNotepad(r: Json): CoachNotepad {
  return {
    workoutId: str(r, "workout_id"),
    clubId: str(r, "club_id"),
    blocks: (Array.isArray(r.blocks) ? r.blocks : []).map(decodeBlock).filter((b): b is NotepadBlock => b !== null),
    notes: typeof r.notes === "string" ? r.notes : "",
    rowerOrder: Array.isArray(r.rower_order) ? r.rower_order.filter((id): id is string => typeof id === "string") : [],
    updatedBy: typeof r.updated_by === "string" ? r.updated_by : null,
  };
}

export function decodeScore(r: Json): NotepadScore {
  const splits = Array.isArray(r.splits_500_ms) ? r.splits_500_ms.filter((s): s is number => typeof s === "number") : null;
  return {
    workoutId: str(r, "workout_id"),
    userId: str(r, "user_id"),
    pieceIndex: num(r.piece_index) ?? 0,
    splitMs: num(r.split_ms),
    timeMs: num(r.time_ms),
    distanceM: num(r.distance_m),
    rate: num(r.rate),
    satOut: r.sat_out === true,
    source: r.source === "scanned" ? "scanned" : "typed",
    splits500Ms: splits,
    updatedBy: typeof r.updated_by === "string" ? r.updated_by : null,
  };
}

/** The workout's page, or null before any coach has changed it. */
export async function loadNotepad(client: SupabaseClient, workoutId: string): Promise<CoachNotepad | null> {
  const { data, error } = await client.from("coach_notepads").select(pageColumns).eq("workout_id", workoutId);
  if (error) throw toError(error);
  const rows = (data ?? []) as Json[];
  return rows.length > 0 ? decodeNotepad(rows[0]) : null;
}

/** Every score the club's coaches have put on the workout's page, typed on the web or scanned on the iPhone. */
export async function loadScores(client: SupabaseClient, workoutId: string): Promise<NotepadScore[]> {
  const rows = await paged<Json>((from, to) =>
    client.from("coach_notepad_scores").select(`${scoreColumns}, splits_500_ms`).eq("workout_id", workoutId)
      .order("user_id").order("piece_index").range(from, to) as never);
  return rows.map(decodeScore);
}

/** Every notepad page among these workouts (the Notebook). */
export async function loadNotepads(client: SupabaseClient, workoutIds: string[]): Promise<CoachNotepad[]> {
  if (workoutIds.length === 0) return [];
  return (await pagedIn(client, "coach_notepads", pageColumns, "workout_id", workoutIds, ["workout_id"])).map(decodeNotepad);
}

/** Every score the club's coaches noted on these workouts (the Notebook). */
export async function loadScoresFor(client: SupabaseClient, workoutIds: string[]): Promise<NotepadScore[]> {
  if (workoutIds.length === 0) return [];
  return (await pagedIn(client, "coach_notepad_scores", scoreColumns, "workout_id", workoutIds, ["workout_id", "user_id", "piece_index"]))
    .map(decodeScore);
}

/** Each rower's 500m splits from their own post linked to the workout (NP3): their main piece's split rows. Rowers whose
 *  post has none aren't in it. Read on its own, so nothing else depends on the column. */
export async function loadPostedSplits(client: SupabaseClient, workoutId: string): Promise<Map<string, number[]>> {
  const rows = await paged<Json>((from, to) =>
    client.from("sessions").select("user_id, segments(label, position, splits_500_ms)").eq("workout_id", workoutId)
      .order("id").range(from, to) as never);
  const result = new Map<string, number[]>();
  for (const row of rows) {
    const user = str(row, "user_id");
    if (result.has(user)) continue;
    const segments = (Array.isArray(row.segments) ? (row.segments as Json[]) : [])
      .filter((s) => s.label !== "warmup" && s.label !== "cooldown")
      .sort((x, y) => (num(x.position) ?? 0) - (num(y.position) ?? 0));
    const main = segments.find((s) => s.label === "main") ?? segments[0];
    const splits = Array.isArray(main?.splits_500_ms) ? main.splits_500_ms.filter((s): s is number => typeof s === "number") : [];
    if (splits.length > 0) result.set(user, splits);
  }
  return result;
}

/** Saves the page's blocks, Notes and erg order (the page is made on its first save). */
export async function savePage(
  client: SupabaseClient, workoutId: string, blocks: readonly NotepadBlock[], notes: string, rowerOrder: readonly string[],
): Promise<void> {
  await call(client, "save_notepad", {
    p_workout: workoutId, p_blocks: blocks.map(encodeBlock), p_notes: notes, p_rower_order: [...rowerOrder],
  });
}

/** Saves one rower's score for one rep: a split, or sat out. Every argument is sent, a missing one as null; the 500m splits
 *  only when there are some, so typing works whether or not the NP3 migration has run. */
export async function saveScore(client: SupabaseClient, score: NotepadScore): Promise<void> {
  const params: Json = {
    p_workout: score.workoutId, p_user: score.userId, p_piece: score.pieceIndex, p_split_ms: score.splitMs,
    p_time_ms: score.timeMs, p_distance_m: score.distanceM, p_rate: score.rate, p_sat_out: score.satOut, p_source: score.source,
  };
  if (score.splits500Ms !== null) params.p_splits_500_ms = score.splits500Ms;
  await call(client, "save_notepad_score", params);
}

/** Takes a score off the page: the box goes back to the rower's own post, or empty. */
export async function deleteScore(client: SupabaseClient, workoutId: string, userId: string, pieceIndex: number): Promise<void> {
  await call(client, "delete_notepad_score", { p_workout: workoutId, p_user: userId, p_piece: pieceIndex });
}
