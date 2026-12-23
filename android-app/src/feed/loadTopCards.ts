import type { SessionBoat } from "@web/coach/boats/boatService";
import { boatsOfSessions } from "@web/coach/boats/boatService";
import { decodeWater, type Json } from "@web/coach/calendar/calendarService";
import { feedBoats } from "@web/coach/rules/boatRules";
import type { WaterSession, WorkoutPiece } from "@web/coach/rules/calendarTypes";
import { day, eventStatus, isOpenForPosting, status, type ErgEvent, type ListItem } from "@web/coach/rules/challengeRules";
import { piecesOf, reps, rowerCardSince } from "@web/coach/rules/notepadRules";
import { loadChallenges, type ChallengeList } from "@/challenges/challengeService";
import { isoDay } from "@/lib/dates";
import { myPredictions } from "@/lib/predictions";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer, type Viewer } from "@/lib/viewer";
import { todaysWorkouts, type TodaysWorkout } from "@/log/todaysWorkouts";
import type { Period } from "@/wrapped/wrappedRules";
import { readyWrapped } from "@/wrapped/wrappedService";

type ScoreRow = {
  workout_id: string; title: string; workout_date: string; pieces: { kind: "distance" | "time"; value: number; reps?: number | null }[] | null; test_key: string | null; erg: number | null;
  piece_index: number; split_ms: number | null; sat_out: boolean; posted_avg_split_ms: number | null;
};
export type CoachScores = { workoutId: string; title: string; day: string; erg: number | null; postedSplitMs: number | null; tiles: { label: string; splitMs: number | null; satOut: boolean }[] };

/** One card per workout a coach noted a split on. A page of only "sat out" isn't worth one. */
export function scoreCards(rows: readonly ScoreRow[], today: string, since: string): CoachScores[] {
  const byWorkout = new Map<string, ScoreRow[]>();
  for (const row of rows) byWorkout.set(row.workout_id, [...(byWorkout.get(row.workout_id) ?? []), row]);
  return [...byWorkout.values()].flatMap((scores) => {
    const [first] = scores;
    if (first.workout_date > today || first.workout_date < since || !scores.some((score) => score.split_ms !== null)) return [];
    const set = (first.pieces ?? []).map((piece): WorkoutPiece => ({ kind: piece.kind, value: piece.value, reps: Math.max(1, piece.reps ?? 1), restMs: null, rateMin: null, rateMax: null, splitMs: null }));
    const count = reps(piecesOf(set, first.title, first.test_key)).length;
    const tiles = Array.from({ length: count }, (_, index) => {
      const score = scores.find((one) => one.piece_index === index);
      return { label: count === 1 ? "Split" : `Piece ${index + 1}`, splitMs: score?.sat_out ? null : score?.split_ms ?? null, satOut: score?.sat_out === true };
    });
    return [{ workoutId: first.workout_id, title: first.title, day: first.workout_date, erg: first.erg, postedSplitMs: first.posted_avg_split_ms, tiles }];
  });
}
async function coachScores(viewer: Viewer): Promise<CoachScores[]> {
  if (!viewer.isRower) return [];
  const since = rowerCardSince(new Date());
  return scoreCards(rowsOf<ScoreRow[]>(await getSupabase().rpc("my_notepad_scores", { p_since: since })), isoDay(new Date()), since);
}

export type FeedBoat = { boat: SessionBoat; session: WaterSession; names: Map<number, string>; mySeat: number | null; from: string | null };
/** The boats I'm in today; once those are over, tomorrow's. */
async function myBoats(viewer: Viewer): Promise<FeedBoat[]> {
  if (!viewer.clubId) return [];
  const client = getSupabase();
  const now = new Date();
  const rows = rowsOf<{ id: string; session_id: string }[]>(await client.rpc("my_boats", { p_from: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString() }).select("id, session_id"));
  if (rows.length === 0) return [];
  const sessionIds = [...new Set(rows.map((row) => row.session_id))];
  const [sessions, boats] = await Promise.all([
    client.from("water_sessions").select().in("id", sessionIds).then((answer) => rowsOf<Json[]>(answer).map(decodeWater)),
    boatsOfSessions(client, sessionIds),
  ]);
  const mine = new Set(rows.map((row) => row.id));
  const pairs = boats.filter((boat) => mine.has(boat.id)).flatMap((boat) => {
    const session = sessions.find((one) => one.id === boat.sessionId);
    return session ? [{ boat, session }] : [];
  }).sort((a, b) => a.session.startsAt.getTime() - b.session.startsAt.getTime());
  const shown = feedBoats(pairs, (pair) => pair.session, now);
  const people = [...new Set(shown.flatMap(({ boat, session }) => [...boat.seats.map((seat) => seat.userId), ...(session.createdBy ? [session.createdBy] : [])]))];
  const { data } = people.length ? await client.from("profiles").select("id, display_name").in("id", people) : { data: [] };
  const nameOf = new Map((data ?? []).map((row) => [row.id as string, row.display_name as string]));
  return shown.map(({ boat, session }) => ({
    boat, session, mySeat: boat.seats.find((seat) => seat.userId === viewer.userId)?.seat ?? null, from: (session.createdBy && nameOf.get(session.createdBy)) || null,
    names: new Map(boat.seats.map((seat) => [seat.seat, nameOf.get(seat.userId) ?? ""])),
  }));
}

/** An erg event shows from the morning of its day until its results can no longer be posted. */
export const showsOnFeed = (event: ErgEvent, now: Date): boolean => {
  const now_ = eventStatus(event, now);
  return now_ === "running" || isOpenForPosting(event, now) || (now_ === "upcoming" && isoDay(event.startsAt) === isoDay(now));
};
function itemsOnNow(list: ChallengeList, now: Date): ListItem[] {
  const all = [...list.groups.onNow, ...list.groups.comingUp, ...list.groups.finished];
  const events = all.flatMap((item) => (item.type === "event" && showsOnFeed(item.event, now) ? [item] : [])).sort((a, b) => a.event.startsAt.getTime() - b.event.startsAt.getTime());
  const running = all.flatMap((item) => (item.type === "challenge" && status(item.challenge, day(now)) === "running" ? [item] : [])).sort((a, b) => a.challenge.endsOn.localeCompare(b.challenge.endsOn));
  return [...events, ...running];
}

export type TopCards = { workouts: TodaysWorkout[]; scores: CoachScores[]; boats: FeedBoat[]; wrapped: Period | null; challenges: { items: ListItem[]; list: ChallengeList } | null };
export const NO_CARDS: TopCards = { workouts: [], scores: [], boats: [], wrapped: null, challenges: null };

/** What goes above the posts. Each part that can't be read keeps what was there before, without taking the others away. */
export async function loadTopCards(held: TopCards): Promise<TopCards> {
  const viewer = await currentViewer();
  const twoK = async () => (await myPredictions()).shown(2000)?.predictedSplitSeconds ?? null;
  const [workouts, scores, boats, wrapped, challenges] = await Promise.all([
    todaysWorkouts(getSupabase(), twoK).catch(() => held.workouts),
    coachScores(viewer).catch(() => held.scores),
    myBoats(viewer).catch(() => held.boats),
    readyWrapped().catch(() => held.wrapped),
    viewer.isRower ? loadChallenges().then((list) => ({ items: itemsOnNow(list, new Date()), list }), () => held.challenges) : null,
  ]);
  return { workouts, scores, boats, wrapped, challenges };
}
