// The Boats page's rules (CoachBoatsViewModel): today's and upcoming sessions, the "N boats · N rowers" lines, and who
// can come to a session but isn't in a boat yet.
import { dayLabel, time } from "../rules/calendarRules";
import type { ClubMember, Practice, WaterSession } from "../rules/calendarTypes";
import type { SessionAvailability, SessionBoat } from "./boatService";
import { lookOf } from "../calendar/v2/weekAgenda";

const isSameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Today's water sessions, and the ones after today (the page reads from the start of today, soonest first). */
export function splitSessions(sessions: WaterSession[], now: Date): { today: WaterSession[]; upcoming: WaterSession[] } {
  return {
    today: sessions.filter((s) => isSameDay(s.startsAt, now)),
    upcoming: sessions.filter((s) => !isSameDay(s.startsAt, now)),
  };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "4 boats · 12 rowers" (a rower in two boats counts once). */
export function boatsSummary(boats: readonly Pick<SessionBoat, "seats">[]): string {
  const rowers = new Set(boats.flatMap((b) => b.seats.map((s) => s.userId))).size;
  return `${plural(boats.length, "boat")} · ${plural(rowers, "rower")}`;
}

/** The summary over the boats of several sessions. */
export function sessionsSummary(sessions: WaterSession[], boats: ReadonlyMap<string, SessionBoat[]>): string {
  return boatsSummary(sessions.flatMap((s) => boats.get(s.id) ?? []));
}

/** "Sat 17 Oct · 07:00". */
export function whenOf(session: Pick<WaterSession, "startsAt">): string {
  return `${dayLabel(session.startsAt)} · ${time(session.startsAt)}`;
}

/** A session's rowers who said they can go but aren't in one of its boats. */
export function unseatedFor(
  session: WaterSession,
  availability: SessionAvailability | null,
  boats: ReadonlyMap<string, SessionBoat[]>,
  members: readonly ClubMember[],
): ClubMember[] {
  if (!availability) return [];
  const seated = new Set((boats.get(session.id) ?? []).flatMap((b) => b.seats.map((s) => s.userId)));
  return members.filter((m) => availability.available.has(m.id) && !seated.has(m.id));
}

/** How far ahead Boats looks for outings on the Calendar with no boats yet: this week and next, as Needs doing does. */
export const OUTINGS_AHEAD_DAYS = 14;

/** The Calendar's outings that aren't cancelled and have no boats planned yet, soonest first: Boats lists them beside the
 *  planned ones, so an outing never looks missing just because nobody has crewed it. */
export function unplannedOutings(practices: readonly Practice[], sessions: readonly Pick<WaterSession, "practiceId">[]): Practice[] {
  const planned = new Set(sessions.map((s) => s.practiceId).filter((id): id is string => id !== null && id !== undefined));
  return practices
    .filter((p) => !p.cancelled && lookOf(p) === "outing" && !planned.has(p.id))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
