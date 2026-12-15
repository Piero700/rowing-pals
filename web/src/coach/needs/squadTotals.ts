// "Squad · last 4 weeks" (decision 130): attendance, erg metres and the 2k trend of the rowers in view.
import { lastWeeks, volumeIn } from "../compare/compareRules";
import type { RosterData } from "../predictions/rosterData";
import { totalsOf, type Totals } from "../rules/calendarRules";
import { NEEDS } from "../tokens";
import { windowMarks, type NeedsWeekData } from "./needsYouRules";

/** Present and Late of the sessions counted, over all these rowers together. */
export const squadAttendance = (data: NeedsWeekData, rowerIds: ReadonlySet<string>, today: Date): Totals =>
  totalsOf(windowMarks(data, today), new Set(rowerIds));

/** Their erg metres over the same four weeks, as Compare adds them up. */
export function squadErgMetres(roster: Pick<RosterData, "totals">, rowerIds: ReadonlySet<string>, today: Date): number {
  const period = lastWeeks(NEEDS.weeks, today);
  return [...rowerIds].reduce((sum, id) => sum + volumeIn(period, roster.totals, id), 0);
}
