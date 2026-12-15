// Reads what Needs you's week lines are worked out from, through the Calendar's own reads: no new query.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "../rules/calendarRules";
import { boatsOfSessions, sessionsBetween } from "../boats/boatService";
import { coachesNotRowing, loadClubPractices, loadMarksFor, loadMembers, loadNextWeek, loadWeekStart } from "../calendar/calendarService";
import { loadRosterData, type RosterData } from "../predictions/rosterData";
import { NEEDS } from "../tokens";
import { progressDays, type NeedsWeekData } from "./needsYouRules";

/** The club's rowers (not its coaches, unless they're in a squad), next week's answers, the last four weeks' practices with the register's marks, and the water
 * sessions of the next seven days with their boats (the boats service's own reads). A database
 * error is thrown with the database's own message. */
export async function loadNeedsWeek(client: SupabaseClient, clubId: string, now: Date = new Date()): Promise<NeedsWeekData> {
  const weekStartsOn = await loadWeekStart(client, clubId);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = addDays(today, 1 - NEEDS.weeks * 7);
  const [members, coaches, nextWeek, practices] = await Promise.all([
    loadMembers(client, clubId),
    coachesNotRowing(client, clubId),
    loadNextWeek(client, clubId, weekStartsOn, now),
    loadClubPractices(client, clubId, from, addDays(today, 1)),
  ]);
  const [marks, sessions] = await Promise.all([
    loadMarksFor(client, practices.filter((p) => !p.cancelled).map((p) => p.id)),
    sessionsBetween(client, clubId, today, addDays(today, NEEDS.boatDays)),
  ]);
  const boats = await boatsOfSessions(client, sessions.map((s) => s.id));
  return { weekStartsOn, members: members.filter((m) => !coaches.has(m.id)), nextWeek, practices, marks, water: { sessions, boats } };
}

/** What the progress lines need: the club's roster and sessions read from four weeks ago (the EARLIEST day predictions are
 * asked for, so every later day has its full 90-day window; `loadRosterData` pages past 1,000 sessions). A database error
 * is thrown with the database's own message. */
export async function loadNeedsProgress(client: SupabaseClient, clubId: string, now: Date = new Date()): Promise<RosterData> {
  const [roster, coaches] = await Promise.all([loadRosterData(client, clubId, progressDays(now)[0]), coachesNotRowing(client, clubId)]);
  return { ...roster, profiles: roster.profiles.filter((p) => !coaches.has(p.id)) };
}
