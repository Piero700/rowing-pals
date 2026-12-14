/** How challenges read (port of DesignSystem/ChallengeText.swift, decision 91): their days, what's left, your progress. */
import { clubTotal, daysLeft, day, squadRows, status, type Challenge, type ChallengeStanding, type SquadLike } from "./challengeRules";
import { dayLabel, parseDay, shortDay } from "./calendarRules";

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
