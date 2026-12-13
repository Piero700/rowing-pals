// Reads what Needs you's week lines are worked out from, through the Calendar's own reads: no new query.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "../rules/calendarRules";
import { loadClubPractices, loadMarksFor, loadMembers, loadNextWeek, loadWeekStart } from "../calendar/calendarService";
import { NEEDS } from "../tokens";
import type { NeedsWeekData } from "./needsYouRules";

/** The club's rowers, next week's answers, and the last four weeks' practices with the register's marks. A database
 * error is thrown with the database's own message. */
export async function loadNeedsWeek(client: SupabaseClient, clubId: string, now: Date = new Date()): Promise<NeedsWeekData> {
  const weekStartsOn = await loadWeekStart(client, clubId);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = addDays(today, 1 - NEEDS.weeks * 7);
  const [members, nextWeek, practices] = await Promise.all([
    loadMembers(client, clubId),
    loadNextWeek(client, clubId, weekStartsOn, now),
    loadClubPractices(client, clubId, from, addDays(today, 1)),
  ]);
  const marks = await loadMarksFor(client, practices.filter((p) => !p.cancelled).map((p) => p.id));
  return { weekStartsOn, members, nextWeek, practices, marks };
}
