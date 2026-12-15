// Reads what Needs doing's lines are worked out from, through the Calendar's own reads: no new query.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, weekStart } from "../rules/calendarRules";
import { startOfDay } from "../rules/dates";
import { boatsOfSessions, sessionsBetween } from "../boats/boatService";
import { coachesNotRowing, loadClubPractices, loadMarksFor, loadMembers, loadWeekAnswers, loadWeekStart } from "../calendar/calendarService";
import { loadRosterData, type RosterData } from "../predictions/rosterData";
import { NEEDS } from "../tokens";
import { progressDays, type NeedsWeekData } from "./needsYouRules";

/** The club's rowers (not its coaches, unless they're in a squad), the answers of the week holding `week` (this one when
 * null) and of the one after, the last four weeks' practices, the register's marks for all of those that have started, and
 * the two weeks' outings with their boats. A database error is thrown with the database's own message. */
export async function loadNeedsWeek(client: SupabaseClient, clubId: string, now: Date = new Date(), week: Date | null = null): Promise<NeedsWeekData> {
  const weekStartsOn = await loadWeekStart(client, clubId);
  const today = startOfDay(now);
  const from = weekStart(week ?? today, weekStartsOn);
  const [members, coaches, shownWeek, nextWeek, practices, sessions] = await Promise.all([
    loadMembers(client, clubId),
    coachesNotRowing(client, clubId),
    loadWeekAnswers(client, clubId, from),
    loadWeekAnswers(client, clubId, addDays(from, 7)),
    loadClubPractices(client, clubId, addDays(today, 1 - NEEDS.weeks * 7), addDays(today, 1)),
    sessionsBetween(client, clubId, from, addDays(from, 14)),
  ]);
  const started = [...practices, ...shownWeek.practices, ...nextWeek.practices].filter((p) => !p.cancelled && p.startsAt <= now).map((p) => p.id);
  const [marks, boats] = await Promise.all([
    loadMarksFor(client, [...new Set(started)]),
    boatsOfSessions(client, sessions.map((s) => s.id)),
  ]);
  return { weekStartsOn, from, members: members.filter((m) => !coaches.has(m.id)), shownWeek, nextWeek, practices, marks, water: { sessions, boats } };
}

/** What the progress lines need: the club's roster and sessions read from four weeks ago (the EARLIEST day predictions are
 * asked for, so every later day has its full 90-day window; `loadRosterData` pages past 1,000 sessions). A database error
 * is thrown with the database's own message. */
export async function loadNeedsProgress(client: SupabaseClient, clubId: string, now: Date = new Date()): Promise<RosterData> {
  const [roster, coaches] = await Promise.all([loadRosterData(client, clubId, progressDays(now)[0]), coachesNotRowing(client, clubId)]);
  return { ...roster, profiles: roster.profiles.filter((p) => !coaches.has(p.id)) };
}
