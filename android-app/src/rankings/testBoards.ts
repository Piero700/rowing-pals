import { fetchAllPages } from "@web/lib/fetchAllPages";
import { sorted } from "@web/coach/rules/clubTestRules";
import { loadStreaks } from "@/feed/feedService";
import { duration, grouped } from "@/lib/format";
import { myPredictions } from "@/lib/predictions";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer, type Viewer } from "@/lib/viewer";
import { clubTest, STANDARD_TESTS, type ClubTestRow, type Test } from "@/log/tests";
import { filtersText, ownFilters, rankedIds, type Filters } from "./filters";

export type Club = { name: string; is_verified?: boolean | null };
type Result = { user_id: string; distance_key: string; distance_m: number; time_ms: number };
export const resultText = (test: Test, result: { distance_m: number; time_ms: number }) => (test.durationMs !== null ? `${grouped(result.distance_m)}m` : duration(result.time_ms));
const isBetter = (test: Test, a: Result, b: Result) => (test.durationMs !== null ? a.distance_m > b.distance_m : a.time_ms < b.time_ms);

/** Each rower's best result for one test, best first. */
export function bestEach<R extends Result>(test: Test, results: readonly R[]): R[] {
  const best = new Map<string, R>();
  for (const result of results) {
    const held = best.get(result.user_id);
    if (!held || isBetter(test, result, held)) best.set(result.user_id, result);
  }
  return [...best.values()].sort((a, b) => (isBetter(test, a, b) ? -1 : isBetter(test, b, a) ? 1 : 0));
}

const canManage = (viewer: Viewer) => viewer.clubId !== null && ["owner", "co_owner", "admin"].includes(viewer.clubRole);
export type ClubTestInfo = ClubTestRow & { distanceM: number | null; durationMs: number | null };
async function clubTests(clubId: string | null): Promise<ClubTestInfo[]> {
  if (!clubId) return [];
  const rows = rowsOf<ClubTestRow[]>(await getSupabase().from("club_tests").select("id, club_id, label, distance_m, duration_ms").eq("club_id", clubId));
  return sorted(rows.map((row) => ({ ...row, distanceM: row.distance_m, durationMs: row.duration_ms })));
}

export type TestTile = { test: Test; best: string | null; predicted: string | null };
export type GroupBest = { test: Test; leader: { id: string; name: string; timeMs: number } | null; isYou: boolean; standing: string };
export type Tests = { tiles: TestTile[]; clubTests: ClubTestInfo[]; canManage: boolean; group: { caption: string; bests: GroupBest[] } | null };

/** "6.5s", or "1:04.2" from a minute. */
export const gapText = (ms: number) => (ms < 60_000 ? `${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)}s` : duration(ms));

type Named = Result & { profiles: { display_name: string } };
export function groupBest(test: Test, results: readonly Named[], me: string): GroupBest {
  const ranked = bestEach(test, results.filter((result) => result.distance_key === test.key));
  const own = ranked.find((result) => result.user_id === me);
  // A tie goes to you.
  const first = own && ranked[0].time_ms === own.time_ms ? own : ranked[0];
  if (!first) return { test, leader: null, isYou: false, standing: "No results in your group yet" };
  const isYou = first === own;
  return {
    test, isYou, leader: { id: first.user_id, name: first.profiles.display_name, timeMs: first.time_ms },
    standing: isYou ? "Fastest in your group" : own ? `You’re ${gapText(own.time_ms - first.time_ms)} behind` : "No result from you yet",
  };
}

const GROUP_BEST_KEYS = ["2k", "5k"];
async function groupBests(viewer: Viewer): Promise<Tests["group"]> {
  const own = ownFilters(viewer);
  const ids = rankedIds(viewer, "club");
  if (!own.gender || !viewer.clubId || ids.length === 0) return null;
  const read = (table: string) =>
    getSupabase().from(table).select("user_id, distance_key, distance_m, time_ms, profiles(display_name)").in("user_id", ids).in("distance_key", GROUP_BEST_KEYS).eq("gender_at_time", own.gender).eq("category_at_time", own.level)
      .then((answer) => rowsOf<Named[]>(answer));
  const [photographed, entered] = await Promise.all([read("test_results"), read("entered_results").then((rows) => rows, () => [])]);
  const results = [...photographed, ...entered];
  return { caption: filtersText(own), bests: STANDARD_TESTS.filter((test) => GROUP_BEST_KEYS.includes(test.key)).map((test) => groupBest(test, results, viewer.userId)) };
}

export async function loadTests(): Promise<Tests> {
  const viewer = await currentViewer();
  const mine = (table: string) =>
    getSupabase().from(table).select("user_id, distance_key, distance_m, time_ms").eq("user_id", viewer.userId).then((answer) => rowsOf<Result[]>(answer));
  const [club, photographed, entered, group, predictions] = await Promise.all([
    clubTests(viewer.clubId).catch(() => []), mine("test_results"), mine("entered_results").then((rows) => rows, () => []), groupBests(viewer).catch(() => null), myPredictions().catch(() => null),
  ]);
  const results = [...photographed, ...entered];
  const tiles = [...STANDARD_TESTS, ...club.map(clubTest)].map((test) => {
    const best = bestEach(test, results.filter((result) => result.distance_key === test.key))[0];
    return { test, best: best ? resultText(test, best) : null, predicted: (test.distanceM !== null && predictions?.shown(test.distanceM)?.predictedTotalTimeFormatted) || null };
  });
  return { tiles, clubTests: club, canManage: canManage(viewer), group };
}

export type BoardRow = Result & {
  split_ms: number; category_at_time: string; set_at: string; isEntered: boolean; streak: number;
  profiles: { display_name: string; clubs: Club | null }; segments?: { was_edited: boolean | null } | null;
};
export type TestBoard = { test: Test | null; rows: BoardRow[]; clubTestId: string | null };

export async function loadTestBoard(key: string, filters: Filters): Promise<TestBoard> {
  const viewer = await currentViewer();
  const client = getSupabase();
  const row = key.startsWith("club:") ? (await clubTests(viewer.clubId)).find((test) => clubTest(test).key === key) : undefined;
  const test = row ? clubTest(row) : STANDARD_TESTS.find((one) => one.key === key) ?? null;
  const ids = rankedIds(viewer, filters.scope);
  const clubTestId = row && canManage(viewer) ? row.id : null;
  if (!test || ids.length === 0) return { test, rows: [], clubTestId };
  const read = (table: string, more: string) =>
    fetchAllPages<Omit<BoardRow, "isEntered" | "streak">>((from, to) => {
      let ask = client.from(table).select(`user_id, distance_key, distance_m, time_ms, split_ms, category_at_time, set_at, profiles(display_name, clubs(*))${more}`).eq("distance_key", key).in("user_id", ids);
      if (filters.gender) ask = ask.eq("gender_at_time", filters.gender);
      if (filters.level) ask = ask.eq("category_at_time", filters.level);
      return ask.order("user_id").order("set_at").range(from, to) as never;
    });
  const [photographed, entered] = await Promise.all([read("test_results", ", segments(was_edited)"), read("entered_results", "").catch(() => [])]);
  const best = bestEach(test, [...photographed.map((result) => ({ ...result, isEntered: false })), ...entered.map((result) => ({ ...result, isEntered: true }))]);
  const streaks = await loadStreaks(client, best.map((result) => result.user_id)).catch(() => new Map<string, number>());
  return { test, clubTestId, rows: best.map((result) => ({ ...result, streak: streaks.get(result.user_id) ?? 0 })) };
}

export async function addClubTest(distanceM: number | null, seconds: number | null): Promise<void> {
  rowsOf(await getSupabase().rpc("create_club_test", { p_distance_m: distanceM, p_duration_ms: seconds === null ? null : seconds * 1000 }));
}
export async function deleteClubTest(id: string): Promise<void> {
  rowsOf(await getSupabase().rpc("delete_club_test", { p_test: id }));
}
