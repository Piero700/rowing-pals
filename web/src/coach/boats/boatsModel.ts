// The Boats page's rules (CoachBoatsViewModel): today's and upcoming sessions, the "N boats · N rowers" lines, and who's
// going to the next session but isn't in a boat yet.
import { dayLabel, time } from "../rules/calendarRules";
import type { ClubMember, WaterSession } from "../rules/calendarTypes";
import type { SessionAvailability, SessionBoat } from "./boatService";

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

/** "Saturday". */
export function weekdayName(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(date);
}

/** The next session's rowers who said they can go but aren't in a boat; null when there is no one (or nothing to check against). */
export function unseatedFor(
  next: WaterSession | undefined,
  availability: SessionAvailability | null,
  boats: ReadonlyMap<string, SessionBoat[]>,
  members: readonly ClubMember[],
): { session: WaterSession; people: ClubMember[] } | null {
  if (!next || !availability) return null;
  const seated = new Set((boats.get(next.id) ?? []).flatMap((b) => b.seats.map((s) => s.userId)));
  const people = members.filter((m) => availability.available.has(m.id) && !seated.has(m.id));
  return people.length === 0 ? null : { session: next, people };
}
