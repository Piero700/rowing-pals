// Planning a week quicker (decision 133): copy, move and repeat, each one database function that does all of it or none.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, dayText } from "../../rules/calendarRules";
import { browserZone, call, loadMonth } from "../calendarService";
import type { MonthData } from "../calendarTypes";
import type { CopyRow } from "./copyWeek";

let ready: Promise<boolean> | null = null;
/** Whether the database has these functions yet: copying nothing does nothing. Asked once; a failed try is asked again. */
export function planningReady(client: SupabaseClient): Promise<boolean> {
  ready ??= call(client, "copy_sessions_to_next_week", { p_practices: [], p_workouts: [], p_time_zone: browserZone() }).then(
    () => true,
    () => {
      ready = null;
      return false;
    },
  );
  return ready;
}

/** The week before `week` and `week` itself, read afresh. Both are often in one month's view. */
export async function loadCopyWeeks(client: SupabaseClient, clubId: string, week: Date): Promise<{ before: MonthData; target: MonthData }> {
  const before = await loadMonth(client, clubId, addDays(week, -7));
  const target = addDays(week, 7) <= before.to ? before : await loadMonth(client, clubId, week);
  return { before, target };
}

export async function copySessions(client: SupabaseClient, rows: readonly Pick<CopyRow, "id" | "kind">[]): Promise<number> {
  const ids = (kind: CopyRow["kind"]) => rows.filter((r) => r.kind === kind).map((r) => r.id);
  const made = await call(client, "copy_sessions_to_next_week", { p_practices: ids("practice"), p_workouts: ids("workout"), p_time_zone: browserZone() });
  return typeof made === "number" ? made : rows.length;
}

export async function moveSession(client: SupabaseClient, target: { id: string; kind: "practice" | "workout" }, day: Date, restOfSeries: boolean): Promise<void> {
  if (target.kind === "workout") await call(client, "move_workout", { p_workout: target.id, p_day: dayText(day) });
  else await call(client, "move_session", { p_practice: target.id, p_day: dayText(day), p_rest_of_series: restOfSeries, p_time_zone: browserZone() });
}

/** Makes the weeks after a session until `until`, as one series with it; returns how many. */
export async function repeatSession(client: SupabaseClient, practiceId: string, until: Date): Promise<number> {
  return Number(await call(client, "repeat_session", { p_practice: practiceId, p_until: dayText(until), p_time_zone: browserZone() }));
}
