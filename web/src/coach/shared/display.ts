// How the coach web app words numbers, counts, periods and missing values, so every screen says the same thing.
// Numerals are shown with the `.num` class (tabular figures); the copy here is UK English.


export { kmText } from "../../lib/format";

/** Why a value is absent: nothing has happened yet, it was never recorded, or it doesn't apply to this row. */
export type MissingReason = "none" | "notRecorded" | "na" | "notLoaded";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "1 session", "0 sessions", "2 boats": the plural is `many`, or the singular plus "s". */
export function countText(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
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
