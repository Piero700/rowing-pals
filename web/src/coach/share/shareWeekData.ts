import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMonth } from "../calendar/calendarService";
import type { CalendarEvent } from "../calendar/calendarTypes";
import { addDays, weekStart } from "../rules/calendarRules";
import type { CoachWorkout, Practice, WaterSession, WeekStart } from "../rules/calendarTypes";

/** What the picture needs for this week and next (ShareWeekViewModel.loadWeeks). */
export interface ShareWeekData {
  weekStartsOn: WeekStart;
  /** Local midnight of this week's first day. */
  thisWeek: Date;
  practices: Practice[];
  workouts: CoachWorkout[];
  water: WaterSession[];
  events: CalendarEvent[];
  /** The club's squads, by name. */
  squads: { id: string; name: string }[];
}

const byId = <T extends { id: string }>(rows: T[]): T[] => [...new Map(rows.map((r) => [r.id, r])).values()];

/** This week and next week at once, from the same reads the Calendar's month makes: the month holding this week, and
 * the month holding next week's last day when that is another. */
export async function loadShareWeeks(client: SupabaseClient, clubId: string, now: Date = new Date()): Promise<ShareWeekData> {
  const first = await loadMonth(client, clubId, new Date(now.getFullYear(), now.getMonth(), 1));
  const thisWeek = weekStart(now, first.weekStartsOn);
  const last = addDays(thisWeek, 13);
  const months = [first];
  if (last.getFullYear() !== now.getFullYear() || last.getMonth() !== now.getMonth()) {
    months.push(await loadMonth(client, clubId, new Date(last.getFullYear(), last.getMonth(), 1)));
  }
  return {
    weekStartsOn: first.weekStartsOn, thisWeek,
    practices: byId(months.flatMap((m) => m.practices)),
    workouts: byId(months.flatMap((m) => m.workouts)),
    water: byId(months.flatMap((m) => m.waterSessions)),
    events: byId(months.flatMap((m) => m.events)),
    squads: Object.entries(first.squadNames).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
