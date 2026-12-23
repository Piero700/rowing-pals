import type { SupabaseClient } from "@supabase/supabase-js";
import { loadTags } from "@/feed/feedService";
import { newId } from "@/lib/ids";
import { photoUrls } from "@/lib/photos";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { isBlockedText } from "@/lib/textFilter";
import { currentViewer } from "@/lib/viewer";
import { monitorRow } from "@/monitor/monitorRow";
import { setTags } from "@/post/postService";
import { photosOfPiece, repsOf, splitFor, typedPiece, type DraftPhoto, type Piece, type PieceLabel, type Rep } from "./draft";
import { photoBytes } from "./photoFiles";
import { segmentRows } from "./postSession";
import { averageRate, eventFor, isRanked, mainPiece, results, startReview, workoutLabel, ZONES, type Person, type Review, type Visibility } from "./review";
import { clubTests, openEvents } from "./testService";
import { looksLike, STANDARD_TESTS, type ErgEvent, type Test } from "./tests";

/* A port of the iPhone's ReviewSheetViewModel+Edit: a post put back onto Review, then saved in one go by `edit_session`. */

export type StoredSegment = {
  id: string; label: PieceLabel; position: number; distance_m: number; time_ms: number; rate: number | null; monitor_photo_path: string | null; screen_photo_paths: string[] | null; ocr_confidence: number | null;
  was_edited: boolean; rep_distance_m: number | null; splits_500_ms: number[] | null; is_interval: boolean | null; rep_times_ms: number[] | null; rep_distances_m: number[] | null; rep_rates: number[] | null;
};
export type StoredPost = {
  id: string; user_id: string; posted_by: string | null; caption: string | null; visibility: Visibility; zone: string | null; rpe: number | null; workout_label: string | null; is_ranked: boolean | null;
  erg_event_id: string | null; photo_verified: boolean; segments: StoredSegment[]; session_photos: { path: string; position: number }[];
};
/** A post as it was opened, to compare with what's on screen. */
export type EditedPost = { id: string; eventId: string | null; review: Review; people: Person[] };

const COLUMNS = `id, user_id, posted_by, caption, visibility, zone, rpe, workout_label, is_ranked, erg_event_id, photo_verified,
  segments(id, label, position, distance_m, time_ms, rate, monitor_photo_path, screen_photo_paths, ocr_confidence, was_edited, rep_distance_m, splits_500_ms, is_interval, rep_times_ms, rep_distances_m, rep_rates),
  session_photos(path, position)`;
const inOrder = <T extends { position: number }>(rows: readonly T[]) => [...rows].sort((a, b) => a.position - b.position);

export async function loadPostToEdit(id: string): Promise<EditedPost> {
  const client = getSupabase();
  const viewer = await currentViewer();
  const post = rowsOf<StoredPost | null>(await client.from("sessions").select(COLUMNS).eq("id", id).maybeSingle());
  if (!post) throw new Error("This post isn’t here any more.");
  if (post.user_id !== viewer.userId || (post.posted_by && post.posted_by !== viewer.userId)) throw new Error("You can only edit posts you made yourself.");
  const paths = [...post.segments.flatMap((s) => [s.monitor_photo_path ?? [], s.screen_photo_paths ?? []].flat()), ...post.session_photos.map((photo) => photo.path)];
  const [urls, tests, events, tags] = await Promise.all([photoUrls("monitors", paths), clubTests(viewer.clubId), openEvents(viewer.clubId), loadTags(client, [id])]);
  return {
    id, eventId: post.erg_event_id, people: tags.map((tag) => ({ id: tag.user_id, name: tag.profiles.display_name })),
    review: { ...reviewOf(post, urls, tests, events), me: viewer.userId, tagged: tags.map((tag) => tag.user_id) },
  };
}

/** A posted piece as Review holds it. Its reps become rows again, so a photo added later joins onto them. */
export function pieceOf(stored: StoredSegment, urls: ReadonlyMap<string, string>): Piece {
  const { distance_m: distanceM, time_ms: timeMs } = stored;
  const rate = stored.rate ?? 0;
  const isInterval = stored.is_interval === true;
  const paths = [stored.monitor_photo_path ?? [], stored.screen_photo_paths ?? []].flat();
  const base: Piece = {
    ...typedPiece(stored.label), id: stored.id, distanceM, timeMs, rate, splitMs: splitFor(distanceM, timeMs), ocrConfidence: stored.ocr_confidence ?? 0, wasEdited: stored.was_edited,
    repDistanceM: stored.rep_distance_m, isInterval, intervalAnswered: true,
  };
  if (paths.length === 0) return base;
  const times = stored.rep_times_ms ?? [];
  const metres = stored.rep_distances_m ?? [];
  const reps: Rep[] = isInterval && times.length === metres.length ? times.map((time, i) => ({ distanceM: metres[i], timeMs: time, rate: stored.rep_rates?.[i] ?? 0 })) : [];
  const rows = reps.map((rep, i) => monitorRow({ distanceM: rep.distanceM, timeMs: rep.timeMs, splitMs: splitFor(rep.distanceM, rep.timeMs), rate: rep.rate || null, number: i + 1 }));
  const piece: Piece = {
    ...base, screens: [{ photos: paths.map((path) => ({ uri: urls.get(path) ?? "", storedPath: path })), rows, takenAt: null }], repRows: rows, alreadyEdited: stored.was_edited, keptSplits: stored.splits_500_ms,
    read: { distanceM, timeMs, rate, doesntAddUp: false },
  };
  // A rep corrected to another distance isn't one the title allows, so it would be dropped as a misread row.
  return JSON.stringify(repsOf(piece)) === JSON.stringify(reps) ? piece : { ...piece, editedReps: reps };
}

export function reviewOf(post: StoredPost, urls: ReadonlyMap<string, string>, tests: Test[], events: ErgEvent[]): Review {
  const start = startReview({ selfie: null, isLive: false, typed: false, workout: null });
  const pieces = inOrder(post.segments).map((segment) => pieceOf(segment, urls));
  const main = pieces.find((piece) => piece.label === "main");
  return {
    ...start, isEdit: true, pieces, clubTests: tests, events, caption: post.caption ?? "", visibility: post.visibility, effort: post.rpe === null ? null : Math.round(post.rpe),
    gallery: inOrder(post.session_photos).map(({ path }) => ({ id: path, photo: { uri: urls.get(path) ?? "", storedPath: path }, fields: null })),
    zone: ZONES.find((zone) => zone.key === post.zone)?.key ?? start.zone, test: [...STANDARD_TESTS, ...tests].find((test) => `${test.label} test` === post.workout_label) ?? null,
    onLeaderboards: post.photo_verified ? post.is_ranked !== false : true, countsForEvent: post.erg_event_id !== null,
    // What it was got decided when it was posted, so "is this a test?" isn't asked again.
    askedAbout: main ? (looksLike(main.distanceM, main.timeMs)?.key ?? null) : null,
  };
}

const photoKey = (photo: DraftPhoto) => photo.storedPath ?? photo.uri;
const snapshot = (r: Review) => JSON.stringify([
  r.pieces.map((p) => [p.id, p.label, p.distanceM, p.timeMs, p.rate, p.isInterval, p.isInterval ? repsOf(p) : [], photosOfPiece(p).map(photoKey)]),
  r.gallery.map((item) => photoKey(item.photo)), r.caption, r.visibility, r.zone, r.test?.key, r.effort, r.onLeaderboards, r.countsForEvent, r.tagged,
]);
export const hasChanges = (before: Review, now: Review): boolean => snapshot(before) !== snapshot(now);

/** What `edit_session` takes. `paths` holds each piece's photos by its id. */
export function editPayload(post: EditedPost, r: Review, paths: ReadonlyMap<string, readonly string[]>, gallery: readonly string[]) {
  const numbers = (review: Review) => [mainPiece(review)?.distanceM, mainPiece(review)?.timeMs].join("/");
  // An event that has closed since is kept only while the main piece is still the one it counted.
  const event = r.countsForEvent ? (eventFor(r)?.id ?? (numbers(post.review) === numbers(r) ? post.eventId : null)) : null;
  const ranked = isRanked(r);
  return {
    segments: segmentRows(r, post.id, paths).map((row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null))),
    gallery_paths: gallery, caption: r.caption, visibility: r.visibility, zone: r.zone, workout_label: workoutLabel(r), rpe: r.effort, erg_event_id: event, is_ranked: ranked, avg_rate: averageRate(r),
    results: ranked ? results(r).map((result) => ({ segment_id: result.pieceId, distance_key: result.key, distance_m: result.distanceM, time_ms: result.timeMs })) : [],
  };
}

/** Saves an edited post. New photos go up first under new names, so nothing the post still uses is written over. */
export async function savePost(client: SupabaseClient, post: EditedPost, r: Review, onStep: (step: string) => void): Promise<void> {
  if (isBlockedText(r.caption)) throw new Error("That caption isn’t allowed. Please rephrase it.");
  const { userId } = await currentViewer();
  const stored = async (photo: DraftPhoto): Promise<string> => {
    if (photo.storedPath) return photo.storedPath;
    onStep("Uploading photos…");
    const path = `${userId}/${post.id}/edit-${newId()}.jpg`;
    const { error } = await client.storage.from("monitors").upload(path, await photoBytes(photo.uri), { contentType: "image/jpeg" });
    if (error) throw error;
    return path;
  };
  const paths = new Map<string, string[]>();
  for (const piece of r.pieces) {
    const own: string[] = [];
    for (const photo of photosOfPiece(piece)) own.push(await stored(photo));
    paths.set(piece.id, own);
  }
  const gallery: string[] = [];
  for (const item of r.gallery) gallery.push(await stored(item.photo));
  onStep("Saving…");
  const unused = rowsOf<string[] | null>(await client.rpc("edit_session", { p_session: post.id, p: editPayload(post, r, paths, gallery) })) ?? [];
  // Saved. One of these left behind can't be seen by anyone, so a failure isn't shown.
  const own = unused.filter((path) => path.startsWith(`${userId}/`) && !path.split("/").includes(".."));
  if (own.length > 0) await client.storage.from("monitors").remove(own).catch(() => undefined);
  if (JSON.stringify(r.tagged) !== JSON.stringify(post.review.tagged)) await setTags(client, post.id, r.tagged).catch(() => undefined);
}
