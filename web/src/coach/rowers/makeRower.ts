// CoachingService.makeRower: one rower's card from the roster read and the predictions already worked out.

import type { Prediction } from "../../paceEngine";
import { parseDay, weekStart, type WeekStart } from "../rules/calendarRules";
import * as Rules from "../rules/coachingRules";
import type { CoachRower, Rating } from "../rules/coachingRules";
import { isoDay } from "../predictions/predictionHistory";
import type { RosterData } from "../predictions/rosterData";
import type { SquadPredictions } from "../predictions/computePredictions";

export type RowerCard = CoachRower;

/** The local day a database timestamp falls on. */
const localDay = (timestamp: string): Date => {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

/** Each rated session as a rating on its day. */
export function ratingsOf(data: RosterData, rowerId: string): Rating[] {
  const ratings: Rating[] = [];
  for (const s of data.sessions) {
    if (s.user_id !== rowerId || s.rpe === null) continue;
    const day = parseDay(s.session_date);
    if (day) ratings.push({ day, rpe: s.rpe });
  }
  return ratings;
}

/**
 * The card for `rowerId` as of `asOf`'s day, with weeks starting on the club's day (`startsOn`, which the caller reads
 * from the club: there is no default to fall back on). `predictions` is `usePredictions`' answer, which must include `asOf`'s day;
 * no prediction for the day reads as none to show. Throws when the roster has no such rower.
 */
export function makeRower(
  data: RosterData,
  predictions: SquadPredictions,
  rowerId: string,
  asOf: Date = new Date(),
  startsOn: WeekStart,
): RowerCard {
  const profile = data.profiles.find((p) => p.id === rowerId);
  if (!profile) throw new Error("That rower isn’t in your club.");

  const thisWeek = weekStart(asOf, startsOn);
  let weekMetres = 0;
  let weekSessions = 0;
  let lastDay: Date | null = null;
  for (const total of data.totals) {
    if (total.user_id !== rowerId) continue;
    const day = parseDay(total.day);
    if (!day) continue;
    if (day >= thisWeek) {
      weekMetres += total.distance_m;
      weekSessions += total.session_count;
    }
    if (total.session_count > 0 && (lastDay === null || day > lastDay)) lastDay = day;
  }
  const daysSinceSession = lastDay === null ? null : Rules.daysBetween(lastDay, asOf);

  const prediction: Prediction | null = predictions.get(rowerId)?.get(isoDay(asOf)) ?? null;
  const effort = Rules.effortChangePercent(ratingsOf(data, rowerId), asOf);
  const squads = data.squads.filter((s) => s.memberIds.includes(rowerId));
  const twoKs = data.twoKs.filter((t) => t.user_id === rowerId).map((t) => t.time_ms);

  return {
    id: profile.id,
    displayName: profile.display_name,
    avatarPath: profile.avatar_path,
    category: profile.category,
    gender: profile.gender,
    isPrivate: profile.is_private ?? false,
    isCoach: profile.is_coach ?? false,
    squadNames: squads.map((s) => s.name),
    squadIds: squads.map((s) => s.id),
    weekMetres,
    weekSessions,
    weeklyTargetM: profile.weekly_target_m,
    daysSinceSession,
    twoKBestMs: twoKs.length === 0 ? null : Math.min(...twoKs),
    prediction,
    flags: Rules.flags(prediction, daysSinceSession, Rules.daysBetween(localDay(profile.created_at), asOf), effort),
    shortfallM: Rules.shortfallM(weekMetres, profile.weekly_target_m, asOf, startsOn),
  };
}
