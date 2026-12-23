import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@web/lib/fetchAllPages";
import { isoDay } from "@/lib/dates";
import { rowsOf } from "@/lib/supabase";
import { earliestStreakDay, reachesBack, streakDays } from "@/lib/streak";
import type { Viewer } from "@/lib/viewer";
import type { Post, Tag } from "./post";

export const PAGE = 20;
const RECENT_DAYS = 60;
export type Scope = "following" | "club";
const PIECE = "id, label, position, distance_m, time_ms, split_ms, monitor_photo_path, screen_photo_paths, is_lead, was_edited, is_interval, rep_times_ms, rep_distances_m, rep_rates";
const COLUMNS = `id, user_id, caption, workout_label, total_distance_m, total_time_ms, avg_split_ms, avg_rate, photo_verified, logged_late, is_new_pb, posted_at,
  profiles!sessions_user_id_fkey(display_name, category, gender, clubs(*)), segments(${PIECE}), session_photos(position, path), reactions(kind, user_id), comments(count)`;

/** Whose posts the Feed shows. */
export const peopleIn = (scope: Scope, viewer: Viewer): string[] =>
  scope === "club" ? viewer.clubmateIds : [...new Set([...viewer.followingIds, viewer.userId])];

export async function loadPosts(client: SupabaseClient, people: readonly string[], from: number): Promise<Post[]> {
  if (people.length === 0) return [];
  return rowsOf(await client.from("sessions").select(COLUMNS).in("user_id", people).order("posted_at", { ascending: false }).range(from, from + PAGE - 1));
}

export async function loadTags(client: SupabaseClient, ids: readonly string[]): Promise<Tag[]> {
  if (ids.length === 0) return [];
  return rowsOf(await client.from("session_tags").select("session_id, user_id, profiles(display_name)").in("session_id", ids).order("created_at"));
}

/** Days in a row for each person. Most streaks are short, so the last two months are read first and only a longer one asks for the rest. */
export async function loadStreaks(client: SupabaseClient, people: readonly string[], today = new Date()): Promise<Map<string, number>> {
  const recent = isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - RECENT_DAYS));
  const days = async (ids: readonly string[], since: string) => {
    const active = new Map(ids.map((id) => [id, new Set<string>()]));
    if (ids.length === 0) return active;
    type Row = { user_id: string; day: string };
    const rows = await fetchAllPages<Row>((from, to) =>
      client.from("daily_totals").select("user_id, day, session_count").in("user_id", ids).gte("day", since).gt("session_count", 0).order("user_id").order("day").range(from, to));
    for (const row of rows) active.get(row.user_id)?.add(row.day);
    return active;
  };
  const latest = await days(people, recent);
  const streaks = new Map([...latest].map(([id, active]) => [id, streakDays(active, today)]));
  const unbroken = people.filter((id) => reachesBack(latest.get(id)!, recent, today));
  for (const [id, active] of await days(unbroken, earliestStreakDay(today))) streaks.set(id, streakDays(active, today));
  return streaks;
}

/** Posts a coach can read but not react to or comment on (a private rower they don't follow). */
export async function readOnlyAmong(client: SupabaseClient, viewer: Viewer, ids: readonly string[]): Promise<Set<string>> {
  if (!viewer.isCoach || ids.length === 0) return new Set();
  const { data, error } = await client.rpc("sessions_i_can_interact_with", { p_ids: ids });
  if (error) return new Set();
  const open = new Set(data as string[]);
  return new Set(ids.filter((id) => !open.has(id)));
}

export async function setReaction(client: SupabaseClient, sessionId: string, userId: string, kind: string, on: boolean): Promise<void> {
  const table = client.from("reactions");
  const { error } = on
    ? await table.insert({ session_id: sessionId, user_id: userId, kind })
    : await table.delete().eq("session_id", sessionId).eq("user_id", userId).eq("kind", kind);
  if (error) throw error;
}

export async function pendingClub(client: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await client.from("club_join_requests").select("clubs(name)").eq("user_id", userId).eq("status", "pending");
  return (data as unknown as { clubs: { name: string } | null }[] | null)?.[0]?.clubs?.name ?? null;
}

export type Announcement = { id: string; heading: string; message: string | null; expires_at: string; created_at: string; author: string | null };
export async function liveAnnouncements(client: SupabaseClient, clubId: string | null): Promise<Announcement[]> {
  if (!clubId) return [];
  type Row = Omit<Announcement, "author"> & { created_by: string | null };
  const rows = rowsOf<Row[]>(await client.from("announcements").select("*").eq("club_id", clubId).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }));
  const authors = [...new Set(rows.flatMap((row) => row.created_by ?? []))];
  const names = authors.length ? await client.from("profiles").select("id, display_name").in("id", authors) : { data: [] };
  const byId = new Map((names.data ?? []).map((row: { id: string; display_name: string }) => [row.id, row.display_name]));
  return rows.map((row) => ({ ...row, author: row.created_by ? (byId.get(row.created_by) ?? null) : null }));
}
