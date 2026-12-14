/** How challenges read (port of DesignSystem/ChallengeText.swift, decision 91): their days, what's left, your progress. */
import { clubTotal, daysLeft, day, eventStatus, isOpenForPosting, isRacedOnTime, postingGraceMs, squadRows, status, type Challenge, type ChallengeStanding, type ErgEvent, type ErgEventResult, type SquadLike } from "./challengeRules";
import { dayLabel, parseDay, shortDay, time } from "./calendarRules";

/** "42,000m". */
export const metres = (value: number): string => `${value.toLocaleString("en-GB")}m`;
/** "42.0km". */
export const kilometres = (value: number): string => `${(value / 1000).toFixed(1)}km`;

/** "1st", "2nd", "11th". */
export function ordinal(value: number): string {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  const suffix = ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[value % 10] ?? "th";
  return `${value}${suffix}`;
}

/** "1 – 30 Nov", "28 Oct – 3 Nov", "Sun 1 Nov" for a single day. */
export function days(challenge: Pick<Challenge, "startsOn" | "endsOn">): string {
  const start = parseDay(challenge.startsOn);
  const end = parseDay(challenge.endsOn);
  if (!start || !end) return "";
  if (challenge.startsOn === challenge.endsOn) return dayLabel(start);
  const sameMonth = start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth();
  return `${sameMonth ? start.getDate() : shortDay(start)} – ${shortDay(end)}`;
}

/** "1 – 30 Nov · 100,000m each", "… · 2,000,000m together", "… · 3 squads" (ChallengesView.subtitle). */
export function subtitle(challenge: Pick<Challenge, "startsOn" | "endsOn" | "kind" | "targetM" | "squadIds">): string {
  const goal = challenge.kind === "squads" ? `${challenge.squadIds.length} squads`
    : challenge.targetM === null ? "" : `${metres(challenge.targetM)} ${challenge.kind === "target" ? "each" : "together"}`;
  return `${days(challenge)} · ${goal}`;
}

/** "3 days left", "Last day", "Starts Sun 1 Nov", "Finished 30 Nov". */
export function when(challenge: Pick<Challenge, "startsOn" | "endsOn">, now: Date = new Date()): string {
  switch (status(challenge, day(now))) {
    case "upcoming": {
      const start = parseDay(challenge.startsOn);
      return `Starts ${start ? dayLabel(start) : challenge.startsOn}`;
    }
    case "finished": {
      const end = parseDay(challenge.endsOn);
      return `Finished ${end ? shortDay(end) : challenge.endsOn}`;
    }
    case "running": {
      const left = daysLeft(challenge, now);
      return left <= 1 ? "Last day" : `${left} days left`;
    }
  }
}

/** What a running challenge says about the viewer, with the bar's fill. */
export function progress(
  challenge: Challenge, rows: readonly ChallengeStanding[], squads: readonly SquadLike[], viewerId: string | null,
): { text: string; fraction: number; isDone: boolean } | null {
  switch (challenge.kind) {
    case "target": {
      if (challenge.targetM === null) return null;
      const mine = rows.find((r) => r.userId === viewerId)?.metres ?? 0;
      const done = mine >= challenge.targetM;
      return { text: `${done ? "Done · " : "You · "}${metres(mine)} of ${metres(challenge.targetM)}`, fraction: mine / Math.max(challenge.targetM, 1), isDone: done };
    }
    case "club_total": {
      if (challenge.targetM === null) return null;
      const total = clubTotal(rows);
      return { text: `Club · ${metres(total)} of ${metres(challenge.targetM)}`, fraction: total / Math.max(challenge.targetM, 1), isDone: total >= challenge.targetM };
    }
    case "squads": {
      const ranked = squadRows(rows, squads, challenge.squadIds);
      const leader = ranked[0];
      if (!leader) return null;
      const mine = ranked.findIndex((s) => s.members.some((m) => m.userId === viewerId));
      const text = mine < 0 ? `${leader.name} lead` : mine === 0 ? `Your squad leads: ${leader.name}` : `${leader.name} lead · ${ranked[mine].name} ${ordinal(mine + 1)}`;
      return { text, fraction: mine < 0 ? 1 : ranked[mine].perRowerM / Math.max(leader.perRowerM, 1), isDone: false };
    }
  }
}

// MARK: - Erg events (ChallengeText.window / when(event) / result / group)

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Sat 7 Nov, 09:00–12:00", or "Sat 7 Nov 09:00 – Sun 8 Nov 18:00" over more than a day. */
export function eventWindow(event: Pick<ErgEvent, "startsAt" | "endsAt">): string {
  if (sameDay(event.startsAt, event.endsAt)) return `${dayLabel(event.startsAt)}, ${time(event.startsAt)}–${time(event.endsAt)}`;
  return `${dayLabel(event.startsAt)} ${time(event.startsAt)} – ${dayLabel(event.endsAt)} ${time(event.endsAt)}`;
}

/** "On until 12:00", "Starts Sat 09:00", "Finished Sat 7 Nov"; posting still open says so. */
export function eventWhen(event: ErgEvent, now: Date = new Date()): string {
  const weekday = (d: Date) => dayLabel(d).split(" ")[0];
  switch (eventStatus(event, now)) {
    case "upcoming":
      return `Starts ${sameDay(event.startsAt, now) ? time(event.startsAt) : `${dayLabel(event.startsAt)} ${time(event.startsAt)}`}`;
    case "running":
      return `On until ${sameDay(event.endsAt, now) ? time(event.endsAt) : `${weekday(event.endsAt)} ${time(event.endsAt)}`}`;
    case "finished":
      return isOpenForPosting(event, now)
        ? `Finished · post a piece rowed in it until ${time(new Date(event.endsAt.getTime() + postingGraceMs))}`
        : `Finished ${dayLabel(event.endsAt)}`;
  }
}

/** "1:40.3", or "1:00:00" from an hour (Int.formattedDurationMs). */
export function durationText(ms: number): string {
  const deciseconds = Math.trunc(ms / 100);
  const tenth = deciseconds % 10;
  const totalSeconds = Math.trunc(deciseconds / 10);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.trunc(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.trunc(totalMinutes / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}.${tenth}`;
}

/** A board's value: the time for a distance, the distance for a time. */
export const resultText = (result: Pick<ErgEventResult, "distanceM" | "timeMs">, event: Pick<ErgEvent, "distanceM">): string =>
  isRacedOnTime(event) ? durationText(result.timeMs) : metres(result.distanceM);

/** "Senior men", "Novice women", "Rower". */
export function groupText(result: Pick<ErgEventResult, "gender" | "category">): string {
  const level = result.category === "senior" ? "Senior" : result.category === "novice" ? "Novice" : null;
  const gender = result.gender === "M" ? "men" : result.gender === "F" ? "women" : null;
  if (level && gender) return `${level} ${gender}`;
  return level ?? "Rower";
}
