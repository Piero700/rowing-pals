// Compare's reads, all of them reads that other pages already make: the roster and what predictions need
// (`loadRosterData`, from the period's first day), the members (for who coxes), and the attendance reads the Rowers page
// counts from, with each set workout's linked sessions for the set workout column and Pieces.

import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMembers, loadTerms } from "../calendar/calendarService";
import { loadRosterData, type RosterData } from "../predictions/rosterData";
import { isoDay } from "../predictions/predictionHistory";
import { addDays } from "../rules/calendarRules";
import type { ClubMember, ClubTerm } from "../rules/calendarTypes";
import { attendanceReads, type AttendanceReads } from "../rowers/rowersService";
import type { Period } from "./compareRules";

export interface CompareData {
  data: RosterData;
  members: ClubMember[];
  reads: AttendanceReads;
  /** Why attendance and set workouts couldn't be read; null when they were. */
  readsError: string | null;
}

const noReads = (): AttendanceReads => ({ workouts: [], audiences: new Map(), posted: new Map(), practices: [], marks: [], linked: [] });
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Everything the page shows for `period`. The roster or the members failing fails the page (without the members a cox
 *  would show as a rower); attendance is extra and its failure is carried to the page. */
export async function loadCompare(client: SupabaseClient, clubId: string, period: Period, now: Date): Promise<CompareData> {
  const after = addDays(period.to, 1);
  const until = after < now ? after : now;
  const [data, members, reads] = await Promise.all([
    loadRosterData(client, clubId, period.from),
    loadMembers(client, clubId),
    attendanceReads(client, clubId, period.from, until, isoDay(period.to), now, true)
      .then((r) => ({ r, error: null as string | null }))
      .catch((e: unknown) => ({ r: noReads(), error: message(e) })),
  ]);
  return { data, members, reads: reads.r, readsError: reads.error };
}

/** The club's terms. A failed read rejects with the database's message, so the page never says "no term" when it
 *  couldn't look. */
export const compareTerms = (client: SupabaseClient, clubId: string): Promise<ClubTerm[]> => loadTerms(client, clubId);
