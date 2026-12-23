import type { SupabaseClient } from "@supabase/supabase-js";
import type { Piece, PostClub } from "@/feed/post";
import { duration, metres } from "@/lib/format";
import { selfiePath } from "@/lib/photos";
import { rowsOf } from "@/lib/supabase";

export type PostDetail = {
  id: string; user_id: string; caption: string | null; workout_label: string | null; total_distance_m: number; total_time_ms: number; avg_split_ms: number | null;
  photo_verified: boolean; logged_late: boolean; is_private: boolean; posted_at: string;
  profiles: { id: string; display_name: string; category: string; gender: string | null; clubs: PostClub | null }; segments: Piece[]; session_photos: { position: number; path: string }[];
};
const PIECE = "id, label, position, distance_m, time_ms, split_ms, rate, monitor_photo_path, screen_photo_paths, is_lead, was_edited, is_interval, rep_times_ms, rep_distances_m, rep_rates";
const COLUMNS = `id, user_id, caption, workout_label, total_distance_m, total_time_ms, avg_split_ms, photo_verified, logged_late, is_private, posted_at,
  profiles!sessions_user_id_fkey(id, display_name, category, gender, clubs(*)), segments(${PIECE}), session_photos(position, path)`;

/** Null when the post is gone, or isn't shared with you. */
export async function loadPost(client: SupabaseClient, id: string): Promise<PostDetail | null> {
  const post = rowsOf<PostDetail | null>(await client.from("sessions").select(COLUMNS).eq("id", id).maybeSingle());
  return post && { ...post, segments: [...post.segments].sort((a, b) => a.position - b.position) };
}

export const DELETE_WARNING = "Its photos, splits, any test result, reactions and comments go too, and its metres come off your totals. This can’t be undone.";
export async function deletePost(client: SupabaseClient, post: Pick<PostDetail, "id" | "user_id">): Promise<void> {
  const paths = rowsOf<string[] | null>(await client.rpc("delete_session", { p_session: post.id })) ?? [];
  // Only this rower's own files. A photo left behind can't be seen by anyone, so a failure here isn't shown.
  const own = paths.filter((path) => path.startsWith(`${post.user_id.toLowerCase()}/`) && !path.split("/").includes(".."));
  await Promise.allSettled([
    own.length > 0 ? client.storage.from("monitors").remove(own) : null,
    client.storage.from("selfies").remove([selfiePath(post.user_id, post.id)]),
  ]);
}

export async function setPostPrivate(client: SupabaseClient, id: string, on: boolean): Promise<void> {
  const { error } = await client.rpc("set_session_private", { p_session: id, p_private: on });
  if (error) throw error;
}

export async function blockPerson(client: SupabaseClient, me: string, them: string): Promise<void> {
  const { error } = await client.from("blocks").insert({ blocker_id: me, blocked_id: them });
  if (error) throw error;
}

export const REPORT_REASONS = ["Inappropriate content", "Spam", "Harassment", "Other"] as const;
export async function report(client: SupabaseClient, me: string, what: { session_id: string } | { comment_id: string }, reason: string): Promise<void> {
  const { error } = await client.from("reports").insert({ reporter_id: me, ...what, reason, status: "open" });
  if (error) throw error;
}

export async function setTags(client: SupabaseClient, id: string, people: readonly string[]): Promise<void> {
  const { error } = await client.rpc("set_session_tags", { p_session: id, p_users: people });
  if (error) throw error;
}
export async function removeMyTag(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc("remove_my_tag", { p_session: id });
  if (error) throw error;
}

/** Who posted this for you, when someone you rowed in turns with did. */
export async function postedForYouBy(client: SupabaseClient, id: string, me: string): Promise<string | null> {
  const { data } = await client.from("sessions").select("posted_by, poster:profiles!sessions_posted_by_fkey(display_name)").eq("id", id).maybeSingle();
  const row = data as unknown as { posted_by: string | null; poster: { display_name: string } | null } | null;
  return row?.posted_by && row.posted_by !== me ? (row.poster?.display_name ?? "a rower you rowed with") : null;
}

type Result = { user_id: string; distance_m: number; time_ms: number };
/** A place on a board where everyone counts once, with their best. */
export function placeOf(userId: string, rows: readonly Result[], timed: boolean): number | null {
  const score = (row: Result) => (timed ? -row.distance_m : row.time_ms);
  const best = new Map<string, number>();
  for (const row of rows) best.set(row.user_id, Math.min(best.get(row.user_id) ?? Infinity, score(row)));
  const at = [...best].sort((a, b) => a[1] - b[1]).findIndex(([id]) => id === userId);
  return at < 0 ? null : at + 1;
}

export const ordinal = (n: number): string => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};

const TIMED = new Set(["4min", "30min", "60min"]);
const CLUB_TEST = "club:";
const STANDARD = new Set(["500m", "1k", "2k", "5k", "6k", "10k", ...TIMED]);
export type TestBanner = { label: string; value: string; isBest: boolean; places: string | null };

/** What a test post says: the result, whether it is the rower's best, and where it stands now. */
export async function loadTestBanner(client: SupabaseClient, sessionId: string, author: string): Promise<TestBanner | null> {
  type Row = Result & { distance_key: string; gender_at_time: string; category_at_time: string };
  const mine = rowsOf<Row[]>(await client.from("test_results").select("user_id, distance_key, distance_m, time_ms, gender_at_time, category_at_time").eq("session_id", sessionId)).at(0);
  if (!mine) return null;
  const key = mine.distance_key;
  let label = key;
  let timed = TIMED.has(key);
  if (!STANDARD.has(key)) {
    if (!key.startsWith(CLUB_TEST)) return null;
    const club = rowsOf<{ label: string; duration_ms: number | null } | null>(await client.from("club_tests").select("label, duration_ms").eq("id", key.slice(CLUB_TEST.length)).maybeSingle());
    if (!club) return null;
    label = club.label;
    timed = club.duration_ms !== null;
  }
  const board = rowsOf<(Result & { category_at_time: string })[]>(
    await client.from("test_results").select("user_id, distance_m, time_ms, category_at_time").eq("distance_key", key).eq("gender_at_time", mine.gender_at_time));
  const own = rowsOf<Result[]>(await client.from("test_results").select("user_id, distance_m, time_ms").eq("distance_key", key).eq("user_id", author));
  const overall = placeOf(author, board, timed);
  const level = placeOf(author, board.filter((row) => row.category_at_time === mine.category_at_time), timed);
  const places = [overall && `${ordinal(overall)} overall`, level && `${ordinal(level)} ${mine.category_at_time} ${mine.gender_at_time === "M" ? "men" : "women"}`].filter(Boolean).join(", ");
  return {
    label, value: timed ? metres(mine.distance_m) : duration(mine.time_ms), places: places || null,
    isBest: timed ? Math.max(...own.map((row) => row.distance_m)) === mine.distance_m : Math.min(...own.map((row) => row.time_ms)) === mine.time_ms,
  };
}
