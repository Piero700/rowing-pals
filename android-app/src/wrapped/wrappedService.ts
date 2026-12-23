import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { readyTerm, type Period, type Term } from "./wrappedRules";

type Peak = { start: string; metres: number };
export type Season = {
  metres: number; sessions: number; days: number; timeMs: number; longestStreak: number; biggestWeek: Peak | null; busiestMonth: Peak | null;
  pbs: { key: string; distance_m: number; time_ms: number; day: string }[]; best2kMs: number | null;
  /** How much faster the season's best 2k is than the one before it. */
  fasterMs: number | null;
  place: { place: number; of: number; group: string } | null; trainedWith: { user_id: string; name: string; sessions: number }[]; challengesDone: string[]; zones: { zone: string; time_ms: number }[];
  favouriteTime: string | null;
};
type Answer = Partial<{
  metres: number; sessions: number; days: number; time_ms: number; longest_streak: number; biggest_week: Peak | null; busiest_month: Peak | null; pbs: Season["pbs"] | null; best_2k_ms: number | null; best_2k_before_ms: number | null;
  club_place: Season["place"]; trained_with: Season["trainedWith"] | null; challenges_done: string[] | null; zones: Season["zones"] | null; time_of_day: { morning: number; afternoon: number; evening: number } | null;
}>;

export function seasonOf(row: Answer): Season {
  const best = row.best_2k_ms ?? null;
  const before = row.best_2k_before_ms ?? null;
  const times = row.time_of_day;
  const most = times ? ([["Mornings", times.morning], ["Afternoons", times.afternoon], ["Evenings", times.evening]] as const).reduce((a, b) => (b[1] > a[1] ? b : a)) : null;
  return {
    metres: row.metres ?? 0, sessions: row.sessions ?? 0, days: row.days ?? 0, timeMs: row.time_ms ?? 0, longestStreak: row.longest_streak ?? 0, biggestWeek: row.biggest_week ?? null, busiestMonth: row.busiest_month ?? null,
    pbs: row.pbs ?? [], best2kMs: best, fasterMs: best !== null && before !== null && before > best ? before - best : null,
    place: row.club_place ?? null, trainedWith: row.trained_with ?? [], challengesDone: row.challenges_done ?? [], zones: row.zones ?? [], favouriteTime: most && most[1] > 0 ? most[0] : null,
  };
}

/** The club's terms; none when they can't be read, as the rower can still choose dates. */
export async function clubTerms(): Promise<Term[]> {
  const { clubId } = await currentViewer();
  if (!clubId) return [];
  const { data } = await getSupabase().from("club_terms").select("id, name, starts_on, ends_on").eq("club_id", clubId).order("starts_on");
  return (data ?? []) as Term[];
}
export const readyWrapped = async (): Promise<Period | null> => readyTerm(await clubTerms(), new Date());
export const loadSeason = async (period: Period): Promise<Season> => seasonOf(rowsOf<Answer>(await getSupabase().rpc("season_wrapped", { p_from: period.startsOn, p_to: period.endsOn })));
