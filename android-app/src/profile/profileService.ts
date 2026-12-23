import { fetchAllPages } from "@web/lib/fetchAllPages";
import { photoUrls } from "@/lib/photos";
import { isoDay } from "@/lib/dates";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { followsMe, followState, type FollowState } from "@/people/follows";
import type { ClubRole } from "@web/setup/setupService";
import { bestTiles, mondayOf, postedDays, rankOf, weeklyMetres, type BestTile, type DayTotal, type GridDay, type TestResult, type Week } from "./profileRules";

type Club = { name: string; is_verified?: boolean | null };
type Row = { id: string; display_name: string; username: string | null; category: string; club_id: string | null; club_role: ClubRole | null; is_private: boolean; is_rower: boolean | null; clubs: Club | null };
export type GridPost = { id: string; metres: number; timeMs: number; label: string | null; isPrivate: boolean; photo: string | null };
export type Ranks = { volume: number | null; twoK: number | null; fiveK: number | null };
export type Stats = {
  followers: number; following: number; streak: number; restsLeft: number; sessions: number; weekSessions: number;
  weeks: Week[]; days: GridDay[][]; tests: BestTile[]; posts: GridPost[]; ranks: Ranks | null;
};
export type Profile = {
  id: string; isMe: boolean; name: string; username: string | null; club: Club | null; clubRole: ClubRole | null; category: string; isRower: boolean; isPrivate: boolean;
  follow: FollowState; followsYou: boolean;
  /** Only on your own. */
  requests: number; waitingFor: string | null; invitedBy: string[];
  /** Null for a private rower you don't follow. */
  stats: Stats | null;
};

const LATEST = 30;
const RESTS_A_WEEK = 2;
const clubsWaiting = async (table: string, me: string): Promise<string[]> => {
  const { data } = await getSupabase().from(table).select("clubs(*)").eq("user_id", me).eq("status", "pending");
  return ((data ?? []) as unknown as { clubs: Club | null }[]).flatMap((row) => row.clubs?.name ?? []);
};
const countOf = async (column: "follower_id" | "followee_id", id: string, status: string): Promise<number> => {
  const { count, error } = await getSupabase().from("follows").select("status", { head: true, count: "exact" }).eq(column, id).eq("status", status);
  if (error) throw error;
  return count ?? 0;
};

async function postsOf(id: string): Promise<GridPost[]> {
  type Found = { id: string; total_distance_m: number; total_time_ms: number; workout_label: string | null; is_private: boolean | null; segments: { position: number; monitor_photo_path: string | null }[] };
  const rows = rowsOf<Found[]>(await getSupabase().from("sessions").select("id, total_distance_m, total_time_ms, workout_label, is_private, segments(position, monitor_photo_path)").eq("user_id", id).order("posted_at", { ascending: false }).limit(LATEST));
  const pathOf = (row: Found) => [...row.segments].sort((a, b) => a.position - b.position)[0]?.monitor_photo_path ?? null;
  const urls = await photoUrls("monitors", rows.flatMap((row) => pathOf(row) ?? [])).catch(() => new Map<string, string>());
  return rows.map((row) => ({ id: row.id, metres: row.total_distance_m, timeMs: row.total_time_ms, label: row.workout_label, isPrivate: row.is_private === true, photo: urls.get(pathOf(row) ?? "") ?? null }));
}

/** Where someone stands in their club: this week's metres, and their best 2k and 5k. */
async function ranksIn(clubId: string, id: string): Promise<Ranks> {
  const client = getSupabase();
  const ids = rowsOf<{ id: string }[]>(await client.from("profiles").select("id").eq("club_id", clubId).eq("is_rower", true)).map((row) => row.id);
  if (!ids.includes(id)) return { volume: null, twoK: null, fiveK: null };
  type Result = TestResult & { user_id: string };
  const results = (table: string) => fetchAllPages<Result>((from, to) => client.from(table).select("user_id, distance_key, distance_m, time_ms").in("user_id", ids).in("distance_key", ["2k", "5k"]).order("user_id").order("time_ms").range(from, to));
  const [volume, photographed, entered] = await Promise.all([
    fetchAllPages<{ user_id: string; ranked_distance_m: number }>((from, to) => client.from("daily_totals").select("user_id, ranked_distance_m").in("user_id", ids).gte("day", isoDay(mondayOf(new Date()))).order("user_id").order("day").range(from, to)),
    results("test_results"), results("entered_results").catch(() => []),
  ]);
  const metres = new Map<string, number>();
  for (const row of volume) if (row.ranked_distance_m > 0) metres.set(row.user_id, (metres.get(row.user_id) ?? 0) + row.ranked_distance_m);
  const times = (key: string) => {
    const best = new Map<string, number>();
    for (const row of [...photographed, ...entered]) if (row.distance_key === key) best.set(row.user_id, Math.min(best.get(row.user_id) ?? Infinity, row.time_ms));
    return best;
  };
  return { volume: rankOf(id, metres, true), twoK: rankOf(id, times("2k"), false), fiveK: rankOf(id, times("5k"), false) };
}

async function statsOf(id: string, clubToRankIn: string | null): Promise<Stats> {
  const client = getSupabase();
  const now = new Date();
  const [followers, following, streak, totals, results, posts, ranks] = await Promise.all([
    countOf("followee_id", id, "accepted"), countOf("follower_id", id, "accepted"),
    client.rpc("current_streak", { p_user: id, p_today: isoDay(now) }).then((answer) => rowsOf<{ active_days: number; rest_used_this_week: number }[]>(answer)[0]),
    fetchAllPages<DayTotal>((from, to) => client.from("daily_totals").select("day, distance_m, session_count").eq("user_id", id).order("day").range(from, to)),
    client.from("test_results").select("distance_key, distance_m, time_ms").eq("user_id", id).then((answer) => rowsOf<TestResult[]>(answer)),
    postsOf(id), clubToRankIn ? ranksIn(clubToRankIn, id).catch(() => null) : null,
  ]);
  const monday = isoDay(mondayOf(now));
  const count = (rows: readonly DayTotal[]) => rows.reduce((sum, row) => sum + row.session_count, 0);
  return {
    followers, following, streak: streak?.active_days ?? 0, restsLeft: Math.max(0, RESTS_A_WEEK - (streak?.rest_used_this_week ?? 0)), sessions: count(totals), weekSessions: count(totals.filter((row) => row.day >= monday)),
    weeks: weeklyMetres(totals, now), days: postedDays(totals, now), tests: bestTiles(results), posts, ranks,
  };
}

/** Someone's profile; your own without an id. Null when there's no one there, or one of you has blocked the other. */
export async function loadProfile(who: string | null): Promise<Profile | null> {
  const client = getSupabase();
  const { userId } = await currentViewer();
  const id = who ?? userId;
  const isMe = id === userId;
  const [row, follow, followsYou, requests, waiting, invitedBy] = await Promise.all([
    client.from("profiles").select("*, clubs(*)").eq("id", id).maybeSingle().then((answer) => rowsOf<Row | null>(answer)),
    isMe ? "none" as const : followState(client, id), isMe ? false : followsMe(client, id),
    isMe ? countOf("followee_id", id, "pending").catch(() => 0) : 0, isMe ? clubsWaiting("club_join_requests", id) : [], isMe ? clubsWaiting("club_invites", id) : [],
  ]);
  if (!row) return null;
  const isLocked = !isMe && row.is_private && follow !== "following";
  return {
    id, isMe, name: row.display_name, username: row.username, club: row.clubs, clubRole: row.clubs ? row.club_role ?? "member" : null, category: row.category, isRower: row.is_rower !== false, isPrivate: row.is_private,
    follow, followsYou, requests, waitingFor: waiting[0] ?? null, invitedBy, stats: isLocked ? null : await statsOf(id, isMe ? null : row.club_id),
  };
}
