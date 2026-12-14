// The reads behind a rower's post, as the iPhone's PostDetailViewModel makes them (read-only). The post is read with no
// filter of ours: what the database lets this coach see is what comes back (decision 106, private posts), and a post it
// hides reads as "isn't available".

import type { SupabaseClient } from "@supabase/supabase-js";
import { makeReps, type FeedRep } from "../rules/feedRep";
import { photoUrls } from "./rowersService";
import { catalogue, type TestEntry } from "./testLines";
import { clubTests } from "./rowersService";

export type SegmentLabel = "warmup" | "main" | "cooldown" | "extra";

export interface PostSegment {
  id: string;
  label: SegmentLabel;
  position: number;
  distanceM: number;
  timeMs: number;
  splitMs: number | null;
  rate: number | null;
  monitorPhotoPath: string | null;
  screenPhotoPaths: string[];
  wasEdited: boolean;
  reps: FeedRep[];
}

export interface PostAuthor {
  id: string;
  displayName: string;
  category: string;
  gender: string | null;
}

export interface Post {
  userId: string;
  author: PostAuthor;
  caption: string | null;
  workoutLabel: string | null;
  totalDistanceM: number;
  totalTimeMs: number;
  avgSplitMs: number | null;
  photoVerified: boolean;
  loggedLate: boolean;
  postedAt: Date;
  segments: PostSegment[];
  galleryPaths: string[];
}

/** One photo as the pager and the larger view show it. */
export interface PostPhoto {
  path: string;
  bucket: "monitors" | "selfies";
  caption: string | null;
}

const failure = (error: unknown): Error => {
  if (error instanceof Error) return error;
  const text = (error as { message?: unknown } | null)?.message;
  return new Error(typeof text === "string" ? text : "Couldn't load this post.");
};

/** The selfie's path: the author's id and the post's id, lower case (FeedViewModel.selfiePath). */
export const selfiePath = (userId: string, sessionId: string): string => `${userId.toLowerCase()}/${sessionId.toLowerCase()}.jpg`;

interface SessionRow {
  user_id: string;
  caption: string | null;
  workout_label: string | null;
  total_distance_m: number;
  total_time_ms: number;
  avg_split_ms: number | null;
  photo_verified: boolean;
  logged_late: boolean;
  posted_at: string;
  profiles: { id: string; display_name: string; category: string; gender: string | null } | null;
  segments: {
    id: string; label: SegmentLabel; position: number; distance_m: number; time_ms: number; split_ms: number | null;
    rate: number | null; monitor_photo_path: string | null; screen_photo_paths: string[] | null; was_edited: boolean | null;
    is_interval: boolean | null; rep_times_ms: number[] | null; rep_distances_m: number[] | null; rep_rates: number[] | null;
  }[];
  session_photos: { position: number; path: string }[] | null;
}

/** The post, or null when the database shows this coach nothing for it. */
export async function loadPost(client: SupabaseClient, sessionId: string): Promise<Post | null> {
  const { data, error } = await client
    .from("sessions")
    .select(
      "user_id, type, caption, workout_label, total_distance_m, total_time_ms, avg_split_ms, avg_rate, " +
      "photo_verified, logged_late, is_private, posted_at, " +
      "profiles!sessions_user_id_fkey(id, display_name, category, gender), " +
      "segments(id, label, position, distance_m, time_ms, split_ms, rate, monitor_photo_path, screen_photo_paths, was_edited, is_interval, rep_times_ms, rep_distances_m, rep_rates), " +
      "session_photos(position, path)",
    )
    .eq("id", sessionId)
    .maybeSingle();
  // PGRST116: the one row asked for isn't there (a private post, or one outside this coach's club).
  if (error && (error as { code?: string }).code !== "PGRST116") throw failure(error);
  const row = (data ?? null) as unknown as SessionRow | null;
  if (!row || !row.profiles) return null;
  return {
    userId: row.user_id,
    author: { id: row.profiles.id, displayName: row.profiles.display_name, category: row.profiles.category, gender: row.profiles.gender },
    caption: row.caption,
    workoutLabel: row.workout_label,
    totalDistanceM: row.total_distance_m,
    totalTimeMs: row.total_time_ms,
    avgSplitMs: row.avg_split_ms,
    photoVerified: row.photo_verified,
    loggedLate: row.logged_late,
    postedAt: new Date(row.posted_at),
    segments: [...row.segments].sort((a, b) => a.position - b.position).map((s) => ({
      id: s.id, label: s.label, position: s.position, distanceM: s.distance_m, timeMs: s.time_ms, splitMs: s.split_ms, rate: s.rate,
      monitorPhotoPath: s.monitor_photo_path, screenPhotoPaths: s.screen_photo_paths ?? [], wasEdited: s.was_edited ?? false,
      reps: makeReps(s.is_interval, s.rep_times_ms, s.rep_distances_m, s.rep_rates, s.distance_m, s.time_ms),
    })),
    galleryPaths: [...(row.session_photos ?? [])].sort((a, b) => a.position - b.position).map((p) => p.path),
  };
}

/** Every photo of a piece, its first screen first. */
export const segmentPhotoPaths = (s: Pick<PostSegment, "monitorPhotoPath" | "screenPhotoPaths">): string[] =>
  [...(s.monitorPhotoPath ? [s.monitorPhotoPath] : []), ...s.screenPhotoPaths];

/** The tag on a piece: the main piece shows the workout's name ("UT2", "2k test") instead of "MAIN". */
export const badgeText = (segment: Pick<PostSegment, "label">, workoutLabel: string | null): string =>
  (segment.label === "main" && workoutLabel ? workoutLabel : segment.label).toUpperCase();

/** Every photo in the order the larger view pages through them: each piece's screens in workout order, then the extra
 *  photos, then the selfie when there is one. */
export function allPhotos(post: Post, hasSelfie: boolean, sessionId: string): PostPhoto[] {
  const photos: PostPhoto[] = [];
  for (const segment of post.segments) {
    const paths = segmentPhotoPaths(segment);
    const name = badgeText(segment, post.workoutLabel);
    paths.forEach((path, i) => photos.push({ path, bucket: "monitors", caption: paths.length > 1 ? `${name} · ${i + 1} OF ${paths.length}` : name }));
  }
  for (const path of post.galleryPaths) photos.push({ path, bucket: "monitors", caption: null });
  if (hasSelfie) photos.push({ path: selfiePath(post.userId, sessionId), bucket: "selfies", caption: null });
  return photos;
}

/** Signed links for the post's monitor photos and its selfie; a photo that can't be signed is just missing. */
export async function postPhotoUrls(client: SupabaseClient, post: Post, sessionId: string): Promise<Map<string, string>> {
  const monitorPaths = [...post.segments.flatMap(segmentPhotoPaths), ...post.galleryPaths];
  const own = selfiePath(post.userId, sessionId);
  const [monitors, selfies] = await Promise.all([
    monitorPaths.length ? photoUrls(client, monitorPaths) : Promise.resolve(new Map<string, string>()),
    photoUrls(client, [own], "selfies"),
  ]);
  const urls = new Map<string, string>();
  for (const [path, url] of monitors) urls.set(`monitors/${path}`, url);
  for (const [path, url] of selfies) urls.set(`selfies/${path}`, url);
  return urls;
}

export const photoKey = (photo: Pick<PostPhoto, "bucket" | "path">): string => `${photo.bucket}/${photo.path}`;

// MARK: - Test banner

export interface TestBanner {
  label: string;
  value: { duration: boolean; distanceM: number; timeMs: number };
  isPersonalBest: boolean;
  overallRank: number | null;
  categoryLabel: string | null;
  categoryRank: number | null;
}

interface BoardRow { user_id: string; distance_m: number; time_ms: number }

/** 1-based rank on a board, best result per rower only. */
export function rankOf(userId: string, rows: readonly BoardRow[], isDurationBased: boolean): number | null {
  const best = new Map<string, BoardRow>();
  for (const row of rows) {
    const existing = best.get(row.user_id);
    if (!existing || (isDurationBased ? row.distance_m > existing.distance_m : row.time_ms < existing.time_ms)) best.set(row.user_id, row);
  }
  const ordered = [...best.values()].sort((a, b) => (isDurationBased ? b.distance_m - a.distance_m : a.time_ms - b.time_ms)).map((r) => r.user_id);
  const at = ordered.indexOf(userId);
  return at < 0 ? null : at + 1;
}

/** The post's test result, if it is one, with whether it is the rower's best and where it ranks. */
export async function loadTestBanner(client: SupabaseClient, sessionId: string, authorId: string, clubId: string): Promise<TestBanner | null> {
  const { data, error } = await client.from("test_results")
    .select("distance_key, distance_m, time_ms, gender_at_time, category_at_time").eq("session_id", sessionId);
  if (error) throw failure(error);
  const thisResult = ((data ?? []) as { distance_key: string; distance_m: number; time_ms: number; gender_at_time: string; category_at_time: string }[])[0];
  if (!thisResult) return null;
  const key = thisResult.distance_key;
  const board = (category: string | null) => {
    let query = client.from("test_results").select("user_id, distance_m, time_ms").eq("distance_key", key).eq("gender_at_time", thisResult.gender_at_time);
    if (category) query = query.eq("category_at_time", category);
    return query;
  };
  const [club, own, overall, byCategory] = await Promise.all([
    clubTests(client, clubId, true).catch((e: unknown) => failure(e)),
    client.from("test_results").select("distance_m, time_ms").eq("user_id", authorId).eq("distance_key", key),
    board(null),
    board(thisResult.category_at_time),
  ]);
  for (const r of [own, overall, byCategory]) if (r.error) throw failure(r.error);
  // Without the club's own tests only the standard ones can be named: a result for another one can't be shown, and says why.
  const test: TestEntry | undefined = catalogue(club instanceof Error ? [] : club).find((t) => t.key === key);
  if (!test) {
    if (club instanceof Error) throw club;
    return null;
  }
  const ownRows = (own.data ?? []) as { distance_m: number; time_ms: number }[];
  const ownBest = test.isDurationBased ? Math.max(...ownRows.map((r) => r.distance_m)) : Math.min(...ownRows.map((r) => r.time_ms));
  const isPersonalBest = ownRows.length > 0 && ownBest === (test.isDurationBased ? thisResult.distance_m : thisResult.time_ms);
  const word = thisResult.gender_at_time === "male" ? "men" : "women";
  return {
    label: test.label,
    value: { duration: test.isDurationBased, distanceM: thisResult.distance_m, timeMs: thisResult.time_ms },
    isPersonalBest,
    overallRank: rankOf(authorId, (overall.data ?? []) as BoardRow[], test.isDurationBased),
    categoryLabel: `${thisResult.category_at_time} ${word}`,
    categoryRank: rankOf(authorId, (byCategory.data ?? []) as BoardRow[], test.isDurationBased),
  };
}

// MARK: - Reactions, tags, comments

export interface ReactionKind { key: string; emoji: string; name: string }
/** ReactionCatalog: the picker's kinds, then the two older ones. */
export const REACTIONS: readonly ReactionKind[] = [
  { key: "fire", emoji: "🔥", name: "Fire" }, { key: "muscle", emoji: "💪", name: "Strong" }, { key: "clap", emoji: "👏", name: "Clap" },
  { key: "party", emoji: "🎉", name: "Celebrate" }, { key: "boat", emoji: "🚣", name: "Rowing" }, { key: "heart", emoji: "❤️", name: "Love" },
  { key: "praise", emoji: "🙌", name: "Praise" }, { key: "bolt", emoji: "⚡", name: "Fast" }, { key: "wow", emoji: "😮", name: "Wow" },
  { key: "laugh", emoji: "😂", name: "Laugh" }, { key: "trophy", emoji: "🏆", name: "Trophy" }, { key: "blue_heart", emoji: "💙", name: "Blue heart" },
  { key: "grimace", emoji: "😬", name: "Grimace" }, { key: "eyes", emoji: "👀", name: "Eyes" },
];

export interface ReactionCount { kind: ReactionKind; count: number }

const CORE = ["fire", "grimace", "clap", "eyes"];

/** Who reacted, counted by kind: the four core kinds first, then the others by name. Nothing here lets a coach react. */
export async function loadReactions(client: SupabaseClient, sessionId: string): Promise<ReactionCount[]> {
  const { data, error } = await client.from("reactions").select("user_id, kind").eq("session_id", sessionId);
  if (error) throw failure(error);
  const counts = new Map<string, number>();
  for (const r of (data ?? []) as { kind: string }[]) counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
  const known = (key: string) => REACTIONS.find((k) => k.key === key) ?? { key, emoji: "👍", name: key };
  const keys = [...CORE.filter((k) => counts.has(k)), ...[...counts.keys()].filter((k) => !CORE.includes(k)).sort()];
  return keys.map((k) => ({ kind: known(k), count: counts.get(k) as number }));
}

export interface TrainedWith { userId: string; displayName: string }

/** Who the author trained with; best effort, so a post without the tags table just has no "with" line. */
export async function loadTags(client: SupabaseClient, sessionId: string): Promise<TrainedWith[]> {
  try {
    const { data, error } = await client.from("session_tags").select("session_id, user_id, profiles(display_name)")
      .in("session_id", [sessionId]).order("created_at");
    if (error) return [];
    return ((data ?? []) as unknown as { user_id: string; profiles: { display_name: string } | null }[])
      .map((t) => ({ userId: t.user_id, displayName: t.profiles?.display_name ?? "" })).filter((t) => t.displayName !== "");
  } catch {
    return [];
  }
}

export interface PostComment { id: string; authorId: string; authorName: string; body: string; createdAt: Date }

export async function loadComments(client: SupabaseClient, sessionId: string): Promise<PostComment[]> {
  const { data, error } = await client.from("comments").select("id, user_id, body, created_at, profiles(display_name)")
    .eq("session_id", sessionId).order("created_at", { ascending: true });
  if (error) throw failure(error);
  return ((data ?? []) as unknown as { id: string; user_id: string; body: string; created_at: string; profiles: { display_name: string } | null }[])
    .map((c) => ({ id: c.id, authorId: c.user_id, authorName: c.profiles?.display_name ?? "", body: c.body, createdAt: new Date(c.created_at) }));
}

/** Whether this post can be reacted to or commented on by the signed-in coach (`sessions_i_can_interact_with`).
 *  A coach sees a rower's post without being able to answer it, so the post says so. On any failure it says nothing. */
export async function isReadOnlyForCoach(client: SupabaseClient, sessionId: string): Promise<boolean> {
  try {
    const { data, error } = await client.rpc("sessions_i_can_interact_with", { p_ids: [sessionId] });
    if (error) return false;
    return !((data ?? []) as unknown[]).some((id) => (typeof id === "string" ? id : (id as { id?: string })?.id) === sessionId);
  } catch {
    return false;
  }
}
