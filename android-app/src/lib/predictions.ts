import { athleteFrom, historyDays, historyFrom, isShowable, sessionColumns, type AthleteDetails, type SessionRow } from "@web/coach/predictions/predictionHistory";
import { predict, type Prediction, type SessionInput } from "@web/paceEngine";
import { myBests } from "@/bests/bestService";
import { isoDay } from "./dates";
import { getSupabase, rowsOf } from "./supabase";
import { currentViewer } from "./viewer";

export type { Prediction, SessionInput };
export type MyPredictions = { history: SessionInput[]; predict: (distanceM: number) => Prediction; shown: (distanceM: number) => Prediction | null };

/** The signed-in rower's own times, predicted on the phone from their last 90 days and the bests they've typed in. */
export async function myPredictions(asOf = new Date()): Promise<MyPredictions> {
  const client = getSupabase();
  const viewer = await currentViewer();
  const since = isoDay(new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() - historyDays));
  const [sessions, details, bests] = await Promise.all([
    client.from("sessions").select(sessionColumns).eq("user_id", viewer.userId).eq("type", "erg").gte("session_date", since).then((answer) => rowsOf<SessionRow[]>(answer)),
    client.from("athlete_private").select("birth_date, weight_kg").eq("user_id", viewer.userId).maybeSingle().then((answer) => (answer.data as AthleteDetails | null) ?? undefined),
    myBests(client, viewer.userId).catch(() => []),
  ]);
  const history = historyFrom(sessions, bests);
  const athlete = athleteFrom(viewer.gender, details, asOf);
  const one = (distanceM: number) => predict(history, distanceM, asOf, undefined, athlete);
  return {
    history, predict: one,
    shown: (distanceM) => {
      const prediction = one(distanceM);
      return isShowable(prediction) ? prediction : null;
    },
  };
}
