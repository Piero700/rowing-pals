// The new Needs you's context line under each need: when the session is, and since when the reason has been true.
import { dayLabel, time } from "../rules/calendarRules";
import { startOfDay } from "../rules/dates";
import type { NeedLine } from "./needsYouRules";

const DAY_MS = 86_400_000;

/** What a line's session is called (decision 129). */
const ABOUT_WORD = { practice: "session", water: "outing", land: "gym session" } as const;

/** Whole local calendar days from `from` to `to`, DST-safe. */
function daysBetween(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / DAY_MS);
}

/** "Tue 15 Dec 06:30 outing" for a session line (else "Tue 15 Dec"), and "today", "since Sun", "since 3 Nov" or "no erg
 * posts ever". Either is null when the line has no such fact, so nothing empty is ever shown. */
export function lineContext(line: NeedLine, today: Date): { when: string | null; since: string | null } {
  const { aboutDay, aboutKind, openSince } = line;
  const when = aboutDay ? (aboutKind ? `${dayLabel(aboutDay)} ${time(aboutDay)} ${ABOUT_WORD[aboutKind]}` : dayLabel(aboutDay)) : null;
  if (openSince === undefined) return { when, since: null };
  if (openSince === "never") return { when, since: "no erg posts ever" };
  const ago = daysBetween(startOfDay(openSince), startOfDay(today));
  if (ago <= 0) return { when, since: "today" };
  const label = dayLabel(openSince);
  return { when, since: ago < 7 ? `since ${label.split(" ")[0]}` : `since ${label.slice(label.indexOf(" ") + 1)}` };
}
