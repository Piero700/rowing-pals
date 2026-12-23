import type { SupabaseClient } from "@supabase/supabase-js";
import { isoDay } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { selfiePath } from "@/lib/photos";
import { rowsOf } from "@/lib/supabase";
import { isBlockedText } from "@/lib/textFilter";
import { isTyped, numbersEdited, photosOfPiece, postedReps, postedSplits, splitFor, type Piece } from "./draft";
import { photoBytes } from "./photoFiles";
import {
  allTests, averageRate, averageSplit, eventFor, isManual, isRanked, leadId, peopleOn, results, totalMetres, totalTime, turnOwners, turnsOn, workoutLabel, type Review,
} from "./review";
import { isNewBest, rankedResults, STANDARD_TESTS } from "./tests";
import { turnsIn, type Turn } from "./turns";

type Upload = (bucket: "monitors" | "selfies", path: string, uri: string) => Promise<void>;
const uploader = (client: SupabaseClient): Upload => async (bucket, path, uri) => {
  const { error } = await client.storage.from(bucket).upload(path, await photoBytes(uri), { contentType: "image/jpeg" });
  if (error) throw error;
};
async function check(answer: PromiseLike<{ error: unknown }>): Promise<void> {
  const { error } = await answer;
  if (error) throw error;
}

/** `<rower>/<session>/2.jpg` for a piece's first photo, `2-1.jpg`, `2-2.jpg` for its next screens. */
const monitorPaths = (folder: string, position: number, piece: Piece) => photosOfPiece(piece).map((_, screen) => `${folder}/${position}${screen === 0 ? "" : `-${screen}`}.jpg`);

/**
 * Posts it, and says which post is yours. Photos go up first, so a failed upload never leaves a post without them. Told
 * `onStep` before each part, because on a slow connection the photos take a while.
 */
export async function postSession(client: SupabaseClient, r: Review, onStep: (step: string) => void): Promise<string> {
  if (isBlockedText(r.caption)) throw new Error("That caption isn’t allowed. Please rephrase it.");
  const { data } = await client.auth.getSession();
  const me = data.session?.user.id;
  if (!me) throw new Error("You’ve been signed out. Sign in again to post.");
  const id = newId();
  const folder = `${me}/${id}`;
  const upload = uploader(client);
  const inTurns = turnsOn(r);
  if (inTurns && !r.rowers.includes(me)) throw new Error("Couldn’t post for everyone. Close this and try again.");

  onStep("Uploading photos…");
  // Rowing in turns, only the photos of pieces somebody rowed: nobody's post would show the rest.
  const used = new Set(inTurns ? turnsIn(r.pieces).map((turn) => turn.pieceId) : r.pieces.map((piece) => piece.id));
  const paths = new Map(r.pieces.map((piece, position) => [piece.id, used.has(piece.id) ? monitorPaths(folder, position, piece) : []]));
  if (r.selfie) await upload("selfies", selfiePath(me, id), r.selfie.uri);
  for (const piece of r.pieces) for (const [i, path] of paths.get(piece.id)!.entries()) await upload("monitors", path, photosOfPiece(piece)[i].uri);
  const gallery = r.gallery.map((item, i) => ({ path: `${folder}/gallery-${i}.jpg`, uri: item.photo.uri }));
  for (const { path, uri } of gallery) await upload("monitors", path, uri);

  onStep("Posting…");
  const photos = gallery.map(({ path }, position) => ({ session_id: id, position, path }));
  if (inTurns) {
    await check(client.rpc("post_turns_session", { p: turnsPayload(r, me, id, paths, isoDay(new Date()), await clubmates(client, me)) }));
    // Everyone's posts are saved; a failure here only leaves the other photos off yours.
    if (photos.length > 0) await client.from("session_photos").insert(photos);
    return id;
  }

  const day = isoDay(new Date());
  const ranked = isRanked(r) ? results(r) : [];
  await check(client.from("sessions").insert(sessionRow(r, me, id, day, ranked.length > 0 && (await beatsEarlier(client, me, r)))));
  await check(client.from("segments").insert(segmentRows(r, id, paths)));
  if (photos.length > 0) await check(client.from("session_photos").insert(photos));
  await addToDay(client, me, day, totalMetres(r), isRanked(r));
  if (ranked.length > 0) {
    const profile = rowsOf<{ gender: string | null; category: string }>(await client.from("profiles").select("gender, category").eq("id", me).single());
    if (profile.gender) {
      await check(client.from("test_results").insert(ranked.map((result) => ({
        user_id: me, session_id: id, segment_id: result.pieceId, distance_key: result.key, distance_m: result.distanceM, time_ms: result.timeMs, split_ms: result.splitMs,
        gender_at_time: profile.gender, category_at_time: profile.category,
      }))));
    }
  }
  // The post is saved: a failure here only leaves it untagged, and it can be tagged from its page.
  if (peopleOn(r).length > 0) await client.rpc("set_session_tags", { p_session: id, p_users: peopleOn(r) });
  return id;
}

export function sessionRow(r: Review, me: string, id: string, day: string, isNewPb: boolean) {
  const event = r.countsForEvent ? eventFor(r) : null;
  return {
    id, user_id: me, type: "erg", caption: r.caption.trim() || null, visibility: r.visibility, workout_label: workoutLabel(r), zone: r.zone, ...(r.effort === null ? {} : { rpe: r.effort }),
    total_distance_m: totalMetres(r), total_time_ms: totalTime(r), avg_split_ms: averageSplit(r), avg_rate: averageRate(r), photo_verified: !isManual(r), logged_late: false,
    captured_at: new Date().toISOString(), session_date: day, is_new_pb: isNewPb, is_ranked: isRanked(r), ...(r.workout ? { workout_id: r.workout.id } : {}), ...(event ? { erg_event_id: event.id } : {}),
  };
}

export function segmentRows(r: Review, sessionId: string, paths: ReadonlyMap<string, readonly string[]>) {
  const lead = leadId(r);
  return r.pieces.map((piece, position) => {
    const reps = postedReps(piece);
    const [monitor = null, ...screens] = paths.get(piece.id) ?? [];
    // Every row has the same keys: rows sent together must.
    return {
      id: piece.id, session_id: sessionId, label: piece.label, position, distance_m: piece.distanceM, time_ms: piece.timeMs, split_ms: piece.splitMs, rate: piece.rate,
      monitor_photo_path: monitor, screen_photo_paths: screens.length > 0 ? screens : null, ocr_confidence: isTyped(piece) ? null : piece.ocrConfidence, was_edited: numbersEdited(piece), is_lead: piece.id === lead,
      rep_distance_m: piece.repDistanceM, splits_500_ms: postedSplits(piece), is_interval: piece.isInterval,
      rep_times_ms: reps.length > 0 ? reps.map((rep) => rep.timeMs) : null, rep_distances_m: reps.length > 0 ? reps.map((rep) => rep.distanceM) : null, rep_rates: reps.length > 0 ? reps.map((rep) => rep.rate) : null,
    };
  });
}

/** Judged before this session's results are saved: does any of them beat the rower's earlier ones? */
async function beatsEarlier(client: SupabaseClient, me: string, r: Review): Promise<boolean> {
  const mine = results(r);
  const rows = rowsOf<{ distance_key: string; distance_m: number; time_ms: number }[]>(
    await client.from("test_results").select("distance_key, distance_m, time_ms").eq("user_id", me).in("distance_key", mine.map((result) => result.key)));
  return mine.some((result) => {
    const test = allTests(r).find((t) => t.key === result.key)!;
    return isNewBest(result, test, rows.filter((row) => row.distance_key === result.key).map((row) => ({ distanceM: row.distance_m, timeMs: row.time_ms })));
  });
}

type Day = { distance_m: number; erg_distance_m: number; session_count: number; ranked_distance_m: number; ranked_erg_distance_m: number };
/** Adds to the day's totals, which streaks, charts and leaderboards read. */
async function addToDay(client: SupabaseClient, me: string, day: string, metres: number, ranked: boolean): Promise<void> {
  const now = rowsOf<Day | null>(await client.from("daily_totals").select("*").eq("user_id", me).eq("day", day).maybeSingle());
  const counted = ranked ? metres : 0;
  await check(client.from("daily_totals").upsert({
    user_id: me, day, distance_m: (now?.distance_m ?? 0) + metres, erg_distance_m: (now?.erg_distance_m ?? 0) + metres, session_count: (now?.session_count ?? 0) + 1,
    ranked_distance_m: (now?.ranked_distance_m ?? 0) + counted, ranked_erg_distance_m: (now?.ranked_erg_distance_m ?? 0) + counted,
  }, { onConflict: "user_id,day" }));
}

async function clubmates(client: SupabaseClient, me: string): Promise<ReadonlySet<string>> {
  const own = rowsOf<{ club_id: string | null }>(await client.from("profiles").select("club_id").eq("id", me).single());
  if (!own.club_id) return new Set();
  return new Set(rowsOf<{ id: string }[]>(await client.from("profiles").select("id").eq("club_id", own.club_id)).map((row) => row.id));
}

/** What `post_turns_session` writes: one post for everyone who rowed a piece, in the order they rowed. */
export function turnsPayload(r: Review, me: string, group: string, paths: ReadonlyMap<string, readonly string[]>, day: string, mates: ReadonlySet<string>) {
  const turns = turnsIn(r.pieces);
  const owners = turnOwners(r);
  const event = r.countsForEvent ? eventFor(r) : null;
  return {
    group, photo_verified: !isManual(r), is_ranked: isRanked(r), zone: r.zone, session_date: day,
    rowers: r.rowers.flatMap((rower) => {
      const mine = turns.filter((_, i) => owners[i] === rower);
      if (mine.length === 0) return [];
      const isPoster = rower === me;
      const segment = turnsSegment(mine, paths);
      return [{
        user_id: rower, is_poster: isPoster, visibility: isPoster ? r.visibility : "everyone",
        ...(isPoster ? { ...(r.caption.trim() ? { caption: r.caption.trim() } : {}), ...(r.effort === null ? {} : { rpe: r.effort }), ...(r.workout ? { workout_id: r.workout.id } : {}), ...(event ? { erg_event_id: event.id } : {}), workout_label: workoutLabel(r) } : {}),
        segment, results: isRanked(r) ? turnResults(r, mine, segment, isPoster || mates.has(rower)) : [],
      }];
    }),
  };
}

function turnsSegment(turns: readonly Turn[], paths: ReadonlyMap<string, readonly string[]>) {
  const distance = turns.reduce((sum, turn) => sum + turn.distanceM, 0);
  const time = turns.reduce((sum, turn) => sum + turn.timeMs, 0);
  const rates = turns.flatMap((turn) => turn.rate ?? []);
  const isInterval = turns.length > 1 || turns.some((turn) => turn.isRep);
  const from = [...new Set(turns.map((turn) => turn.pieceId))].map((id) => paths.get(id) ?? []);
  const monitor = from.find((list) => list.length > 0)?.[0];
  const screens = [...new Set(from.flat())].filter((path) => path !== monitor);
  return {
    id: newId(), label: "main", distance_m: distance, time_ms: time, split_ms: splitFor(distance, time),
    rate: rates.length > 0 ? Math.round((rates.reduce((sum, rate) => sum + rate, 0) / rates.length) * 10) / 10 : 0, is_interval: isInterval,
    ...(isInterval ? { rep_times_ms: turns.map((turn) => turn.timeMs), rep_distances_m: turns.map((turn) => turn.distanceM), rep_rates: turns.map((turn) => turn.rate ?? 0) } : {}),
    ...(monitor ? { monitor_photo_path: monitor } : {}), ...(screens.length > 0 ? { screen_photo_paths: screens } : {}),
  };
}

/** The tests one rower's turns meet. The club's own tests count only for people in the club. */
function turnResults(r: Review, turns: readonly Turn[], segment: { id: string; is_interval: boolean; distance_m: number; time_ms: number }, inClub: boolean) {
  const rankable = turns.filter((turn) => turn.photographed);
  if (rankable.length === 0) return [];
  const tests = inClub ? allTests(r) : STANDARD_TESTS;
  const piece = { pieceId: segment.id, label: "main" as const, distanceM: segment.distance_m, timeMs: segment.time_ms, isInterval: segment.is_interval, reps: rankable };
  return rankedResults([piece], tests).map((result) => ({
    segment_id: result.pieceId, distance_key: result.key, distance_m: result.distanceM, time_ms: result.timeMs, split_ms: result.splitMs,
    is_duration_based: tests.find((test) => test.key === result.key)?.durationMs !== null,
  }));
}
