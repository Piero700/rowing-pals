// What the worker does, as a plain function so tests (and browsers without Workers) run the very same code.
// CoachingService.makeRower's prediction step: one 2k prediction per rower per day, null when it isn't showable.

import { predict, type Prediction } from "../../paceEngine";
import { athleteFrom, historyFrom, isShowable, isoDay, type DeclaredBest, type SessionRow } from "./predictionHistory";
import type { RosterData } from "./rosterData";

export type SquadPredictions = Map<string, Map<string, Prediction | null>>;

export const predictionTargetDistance = 2000;

/** rower id → ISO day → that rower's 2k prediction as of the day, or null when it isn't one to show. */
export function computePredictions(data: RosterData, asOfs: readonly Date[]): SquadPredictions {
  const sessionsBy = new Map<string, SessionRow[]>();
  for (const { user_id, ...row } of data.sessions) {
    const list = sessionsBy.get(user_id) ?? [];
    list.push(row);
    sessionsBy.set(user_id, list);
  }
  const bestsBy = new Map<string, DeclaredBest[]>();
  for (const best of data.declaredBests) {
    const list = bestsBy.get(best.user_id ?? "") ?? [];
    list.push(best);
    bestsBy.set(best.user_id ?? "", list);
  }
  const result: SquadPredictions = new Map();
  for (const profile of data.profiles) {
    const history = historyFrom(sessionsBy.get(profile.id) ?? [], bestsBy.get(profile.id) ?? []);
    const perDay = new Map<string, Prediction | null>();
    for (const asOf of asOfs) {
      const athlete = athleteFrom(profile.gender, data.privateDetails[profile.id], asOf);
      const prediction = predict(history, predictionTargetDistance, asOf, undefined, athlete);
      perDay.set(isoDay(asOf), isShowable(prediction) ? prediction : null);
    }
    result.set(profile.id, perDay);
  }
  return result;
}
