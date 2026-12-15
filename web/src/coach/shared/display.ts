// How the coach web app words numbers, counts, periods and missing values, so every screen says the same thing.
// Numerals are shown with the `.num` class (tabular figures); the copy here is UK English.

import { roundHalfAway } from "../rules/coachingRules";

/** Why a value is absent: nothing has happened yet, it was never recorded, or it doesn't apply to this row. */
export type MissingReason = "none" | "notRecorded" | "na" | "notLoaded";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "1 session", "0 sessions", "2 boats": the plural is `many`, or the singular plus "s". */
export function countText(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Metres shown as kilometres to one decimal, with a trailing ".0" dropped: "42.5 km", "60 km", "0 km". */
export function kmText(metres: number): string {
  const km = roundHalfAway(metres / 100) / 10;
  return `${km} km`;
}

/** "82% · 9 of 11 since 1 Dec". With nothing to count, "No sessions yet": that is not 0%. */
export function partsText(n: number, of: number, since?: Date): string {
  if (of === 0) return "No sessions yet";
  const percent = roundHalfAway((n / of) * 100);
  const base = `${percent}% · ${n} of ${of}`;
  return since ? `${base} since ${since.getDate()} ${MONTHS[since.getMonth()]}` : base;
}

/** The words for a missing value. `what` names the thing for "No erg posts yet". */
export function missingText(reason: MissingReason, what?: string): string {
  switch (reason) {
    case "none":
      return what ? `No ${what} yet` : "Nothing yet";
    case "notRecorded":
      return "Not recorded";
    case "na":
      return "—";
    case "notLoaded":
      return "Not loaded";
  }
}

/** A period: "3–10 Dec" within one month, "1 Nov–14 Dec" across two. */
export function periodText(from: Date, to: Date): string {
  const fromDay = from.getDate();
  const toDay = to.getDate();
  const fromMonth = MONTHS[from.getMonth()];
  const toMonth = MONTHS[to.getMonth()];
  if (from.getMonth() === to.getMonth()) return `${fromDay}–${toDay} ${toMonth}`;
  return `${fromDay} ${fromMonth}–${toDay} ${toMonth}`;
}

/** Wording that differs by version: the New version is built for a mouse, so it says "click" (or nothing about the gesture); the Old version keeps "tap". */
export function clickOrTap(isNew: boolean, newText: string, oldText: string): string {
  return isNew ? newText : oldText;
}
