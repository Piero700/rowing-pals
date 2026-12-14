// What a predicted 2k is made from, in words (decision 125): how many erg pieces in the look-back, over which days, and
// how far to trust it. Pure: the Pace Engine's answer is never changed, only described.

import { defaultEngineConfig, type ConfidenceBand, type Prediction, type SessionInput } from "../../paceEngine";
import { dayMonth } from "../rowers/dayMonth";
import { startOfDay } from "../rules/dates";
import { countText, periodText } from "../shared/display";

export type PredictionExplanation = {
  pieces: number;
  from: Date | null;
  to: Date | null;
  band: ConfidenceBand;
  rough: boolean;
  sessionIds: string[];
};

/** The erg pieces the engine reads: pace pieces (not warm-up volume) from `windowDays` (the engine's own window)
 *  before `today` to `today`, oldest first. Later days are dropped, as the engine drops them. */
export function explainedPieces(history: readonly SessionInput[], today: Date): SessionInput[] {
  const last = startOfDay(today);
  const first = new Date(last.getFullYear(), last.getMonth(), last.getDate() - defaultEngineConfig.windowDays);
  return history
    .filter((s) => !s.volumeOnly && startOfDay(s.date) >= first && startOfDay(s.date) <= last)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function explainPrediction(p: Prediction, history: SessionInput[], today: Date): PredictionExplanation {
  const used = explainedPieces(history, today);
  const band = p.confidenceScore;
  return {
    pieces: used.length,
    from: used.length === 0 ? null : startOfDay(used[0].date),
    to: used.length === 0 ? null : startOfDay(used[used.length - 1].date),
    band,
    rough: band === "Low" || band === "Population Estimate" || band === "Insufficient Data",
    sessionIds: used.map((s) => s.id),
  };
}

/** "From 6 pieces, 1 Nov–14 Dec · High confidence", "From 2 pieces, 3–10 Dec · rough guess". */
export function explanationText(e: PredictionExplanation): string {
  if (e.pieces === 0 || e.from === null || e.to === null) return `No erg pieces in the last ${defaultEngineConfig.windowDays} days`;
  const days = e.from.getTime() === e.to.getTime() ? dayMonth(e.from) : periodText(e.from, e.to);
  return `From ${countText(e.pieces, "piece")}, ${days} · ${e.rough ? "rough guess" : `${e.band} confidence`}`;
}
