import { fetchAllPages } from "@web/lib/fetchAllPages";
import { loadStreaks } from "@/feed/feedService";
import { isoDay } from "@/lib/dates";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer, type Viewer } from "@/lib/viewer";
import { rankedIds, type Filters } from "./filters";

export type Period = "week" | "month" | "year";
export type VolumeRow = { id: string; rank: number; name: string; club: { name: string; is_verified?: boolean | null } | null; level: string | null; metres: number; streak: number };
export type VolumeBoard = { viewer: Viewer; rows: VolumeRow[]; inGroup: boolean };

/** The first day of this week (from Monday), month or year: everyone is compared over the same days. */
export function periodStart(period: Period, today = new Date()): string {
  const [year, month, day] = [today.getFullYear(), today.getMonth(), today.getDate()];
  if (period === "year") return isoDay(new Date(year, 0, 1));
  if (period === "month") return isoDay(new Date(year, month, 1));
  return isoDay(new Date(year, month, day - ((today.getDay() + 6) % 7)));
}

type Person = { id: string; display_name: string; category: string | null; clubs: VolumeRow["club"] };
type Total = { user_id: string; ranked_erg_distance_m: number };

export async function loadVolume(filters: Filters, period: Period): Promise<VolumeBoard> {
  const viewer = await currentViewer();
  const client = getSupabase();
  const ids = rankedIds(viewer, filters.scope);
  if (ids.length === 0) return { viewer, rows: [], inGroup: false };
  let who = client.from("profiles").select("id, display_name, category, clubs(*)").in("id", ids);
  if (filters.gender) who = who.eq("gender", filters.gender);
  if (filters.level) who = who.eq("category", filters.level);
  const [people, totals, streaks] = await Promise.all([
    who.then((answer) => rowsOf<Person[]>(answer)),
    // In pages: a club's year is more rows than one answer holds.
    fetchAllPages<Total>((from, to) =>
      client.from("daily_totals").select("user_id, ranked_erg_distance_m").in("user_id", ids).gte("day", periodStart(period)).gt("ranked_erg_distance_m", 0).order("user_id").order("day").range(from, to)),
    loadStreaks(client, ids).catch(() => new Map<string, number>()),
  ]);
  const metres = new Map<string, number>();
  for (const total of totals) metres.set(total.user_id, (metres.get(total.user_id) ?? 0) + total.ranked_erg_distance_m);
  const rows = people
    .map((person) => ({ id: person.id, name: person.display_name, club: person.clubs, level: person.category, metres: metres.get(person.id) ?? 0, streak: streaks.get(person.id) ?? 0 }))
    .filter((row) => row.metres > 0)
    .sort((a, b) => b.metres - a.metres || a.name.localeCompare(b.name))
    .map((row, index) => ({ ...row, rank: index + 1 }));
  return { viewer, rows, inGroup: people.some((person) => person.id === viewer.userId) };
}
