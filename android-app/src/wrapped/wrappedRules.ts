import { dayDate, isoDay } from "@/lib/dates";

export type Term = { id: string; name: string; starts_on: string; ends_on: string };
/** A club term, or the rower's own dates. */
export type Period = { id: string; termId: string | null; title: string; startsOn: string; endsOn: string };

/** How long after a term ends its Wrapped stays on the Feed. */
export const FEED_DAYS = 21;
/** The longest season the rower can choose for themselves. */
export const LONGEST_DAYS = 366;

/** "Michaelmas 2026"; a term already named with a number keeps its name. */
export function termTitle(term: Pick<Term, "name" | "starts_on">): string {
  const name = term.name.trim();
  return /\d/.test(name) ? name : `${name} ${term.starts_on.slice(0, 4)}`;
}

/** The terms that have started, newest first. */
export const periodsFrom = (terms: readonly Term[], today: string): Period[] =>
  terms.filter((term) => term.starts_on <= today).sort((a, b) => b.starts_on.localeCompare(a.starts_on))
    .map((term) => ({ id: term.id, termId: term.id, title: termTitle(term), startsOn: term.starts_on, endsOn: term.ends_on }));

/** The one that's on, or the last one. */
export const defaultPeriod = (periods: readonly Period[], today: string): Period | null => periods.find((p) => p.startsOn <= today && today <= p.endsOn) ?? periods[0] ?? null;

export function readyTerm(terms: readonly Term[], now: Date): Period | null {
  const today = isoDay(now);
  const earliest = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - FEED_DAYS));
  return periodsFrom(terms, today).filter((p) => p.endsOn < today && p.endsOn >= earliest).sort((a, b) => b.endsOn.localeCompare(a.endsOn))[0] ?? null;
}

export function customPeriod(a: string, b: string): Period {
  const [startsOn, endsOn] = a <= b ? [a, b] : [b, a];
  return { id: `custom-${startsOn}-${endsOn}`, termId: null, title: "Your dates", startsOn, endsOn };
}
export const daysIn = (from: string, to: string): number => Math.round((dayDate(to).getTime() - dayDate(from).getTime()) / 86_400_000);
