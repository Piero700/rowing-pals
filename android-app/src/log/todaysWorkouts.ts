import type { SupabaseClient } from "@supabase/supabase-js";
import { piecesSummary, rateText, targetSplitMs, zone as zoneOf } from "@web/coach/rules/workoutRules";
import type { WorkoutPiece } from "@web/coach/rules/calendarTypes";
import { isoDay } from "@/lib/dates";
import { rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";

/** A workout a coach set for today, as its Feed card and Log show it. */
export type TodaysWorkout = {
  id: string; title: string; description: string | null; zone: string | null; testKey: string | null;
  /** "Test", or the zone. */
  badge: string;
  /** "From Sarah Lin · whole club". */
  from: string;
  rate: string | null;
  pieces: string | null;
  targetSplitMs: number | null;
};
type PieceRow = { kind: "distance" | "time"; value: number; reps?: number | null; rest_ms?: number | null; rate_min?: number | null; rate_max?: number | null; split_ms?: number | null };
type Row = {
  id: string; title: string; description: string | null; zone: string | null; test_key: string | null; created_by: string | null; pieces: PieceRow[] | null; audience: "club" | "squads" | "rowers";
  coach_workout_targets: { squad_id: string | null; user_id: string | null }[] | null;
};
type Squad = { id: string; name: string; squad_members: { user_id: string }[] };

const pieceOf = (row: PieceRow): WorkoutPiece => ({
  kind: row.kind, value: row.value, reps: Math.max(1, row.reps ?? 1), restMs: row.rest_ms ?? null, rateMin: row.rate_min ?? null, rateMax: row.rate_max ?? null, splitMs: row.split_ms ?? null,
});

/** Today's workouts the rower hasn't posted for yet. `twoKSplitSeconds` is their predicted 2k split, for a target when the coach set none. */
export async function todaysWorkouts(client: SupabaseClient, twoKSplitSeconds: () => Promise<number | null> = async () => null): Promise<TodaysWorkout[]> {
  const viewer = await currentViewer();
  if (!viewer.isRower || !viewer.clubId) return [];
  const today = isoDay(new Date());
  const set = rowsOf<Row[]>(await client.rpc("my_workouts", { p_from: today, p_to: today }).select("*, coach_workout_targets(squad_id, user_id)"));
  if (set.length === 0) return [];
  // If this can't be read, show them all: the server still refuses a second post.
  const posted = await client.from("sessions").select("workout_id").eq("user_id", viewer.userId).in("workout_id", set.map((row) => row.id));
  const done = new Set((posted.data ?? []).map((row) => row.workout_id as string));
  const open = set.filter((row) => !done.has(row.id));
  if (open.length === 0) return [];
  const coaches = [...new Set(open.flatMap((row) => row.created_by ?? []))];
  const [names, squads, twoK] = await Promise.all([
    client.from("profiles").select("id, display_name").in("id", coaches),
    client.from("squads").select("id, name, squad_members(user_id)").eq("club_id", viewer.clubId),
    twoKSplitSeconds().catch(() => null),
  ]);
  const nameOf = new Map((names.data ?? []).map((row) => [row.id as string, row.display_name as string]));
  const mine = ((squads.data ?? []) as Squad[]).filter((squad) => squad.squad_members.some((member) => member.user_id === viewer.userId));
  return open.map((row) => {
    const pieces = (row.pieces ?? []).map(pieceOf);
    const chosen = new Set((row.coach_workout_targets ?? []).map((target) => target.squad_id));
    const squadNames = mine.filter((squad) => chosen.has(squad.id)).map((squad) => squad.name).sort().join(", ");
    const forWhom = row.audience === "club" ? "whole club" : row.audience === "rowers" ? "you" : squadNames || "your squad";
    const coach = row.created_by ? nameOf.get(row.created_by) : undefined;
    return {
      id: row.id, title: row.title, description: row.description, zone: row.zone, testKey: row.test_key, badge: row.test_key ? "Test" : row.zone ?? "UT2",
      from: coach ? `From ${coach} · ${forWhom}` : `For ${forWhom}`, rate: rateText(pieces), pieces: piecesSummary(pieces),
      targetSplitMs: pieces.length > 0 ? targetSplitMs(pieces[0], zoneOf({ testKey: row.test_key, zone: row.zone }), twoK) : null,
    };
  });
}
