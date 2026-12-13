// CoachingService.rower's arithmetic: one rower's weeks of volume, last four weeks' zone mix and effort, worked out from
// the roster read already on the page (no second read of the same sessions).

import { isTierName, type TierName } from "../../paceEngine";
import { parseDay, type WeekStart } from "../rules/calendarRules";
import * as Rules from "../rules/coachingRules";
import type { RosterData } from "../predictions/rosterData";
import { ratingsOf } from "./makeRower";

export interface RowerDetail {
  /** Metres for each of the last 8 weeks, oldest first; `weekStarts` dates them. */
  weeklyMetres: number[];
  weekStarts: Date[];
  /** The last 4 weeks' metres by zone, UT2 first; empty with no zoned sessions. */
  zoneMix: { zone: TierName; share: number }[];
  /** Average effort per session each week for 8 weeks (null: no ratings that week). */
  weeklyEffort: (number | null)[];
  /** The 4-week average (the dashed line) and the last 7 days' average. */
  monthEffort: number | null;
  recentEffort: number | null;
}

/** Days of zone mix: the last four weeks. */
const zoneMixDays = 28;

export function rowerDetail(data: RosterData, rowerId: string, asOf: Date, startsOn: WeekStart): RowerDetail {
  const days: { day: Date; metres: number }[] = [];
  for (const total of data.totals) {
    if (total.user_id !== rowerId) continue;
    const day = parseDay(total.day);
    if (day) days.push({ day, metres: total.distance_m });
  }
  const metresByZone: Partial<Record<TierName, number>> = {};
  for (const session of data.sessions) {
    if (session.user_id !== rowerId || session.zone === null || !isTierName(session.zone)) continue;
    const day = parseDay(session.session_date);
    if (!day || Rules.daysBetween(day, asOf) >= zoneMixDays) continue;
    metresByZone[session.zone] = (metresByZone[session.zone] ?? 0) + session.segments.reduce((sum, s) => sum + s.distance_m, 0);
  }
  const ratings = ratingsOf(data, rowerId);
  return {
    weeklyMetres: Rules.weeklyMetres(days, asOf, startsOn),
    weekStarts: Rules.weekStarts(8, asOf, startsOn),
    zoneMix: Rules.zoneMix(metresByZone),
    weeklyEffort: Rules.weeklyEffort(ratings, asOf, startsOn),
    monthEffort: Rules.averageEffort(ratings, 28, asOf),
    recentEffort: Rules.averageEffort(ratings, 7, asOf),
  };
}
