// Port of PredictionRange.swift (`_prediction_range`, SPEC.md §5.13, engine v1.5).

import { anchorTier, type Anchor } from "./anchorSelection";
import type { EngineConfig } from "./engineConfig";
import { pyMax, pyMin } from "./pythonParity";
import { isMaximal } from "./tier";

/** Half-width of the likely range around the predicted split, seconds per 500m: one term per independent reason the
 *  number could be off, added in quadrature. A maximal anchor projects from its own distance; a submaximal one has
 *  already been converted to the 2000m reference, so it projects from there. */
export function predictionRange(
  anchor: Anchor,
  targetDistance: number,
  spreadS: number,
  tiersRepresented: number,
  loadConfidence: number,
  asOfDay: number,
  config: EngineConfig,
  paulDoubtShare = 1.0,
  steadyTracked = false,
  steadyGain = 0.0,
  volumeGain = 0.0,
): number {
  const daysAgo = asOfDay - anchor.day;
  const projectionFrom = isMaximal(anchorTier(anchor)) ? anchor.effectiveDistanceM : config.referenceDistanceM;
  const doublings = Math.abs(Math.log2(targetDistance / pyMax(projectionFrom, 1e-9)));
  let stale = Math.max(0, daysAgo - config.recentAnchorDays) * config.rangePerStaleDayS;
  if (steadyTracked) stale *= config.rangeStaleShareWhenTracked;
  const terms = [
    anchor.rangeBase ?? config.rangeBaseSplitS[anchor.tag] ?? 0.0,
    stale,
    doublings * config.rangePerDoublingS * paulDoubtShare,
    config.rangeGainShare * Math.abs(steadyGain),
    config.rangeGainShare * Math.abs(pyMin(0.0, volumeGain)),
    tiersRepresented >= 2 ? spreadS * config.rangeSpreadShare : 0.0,
    (1.0 - loadConfidence) * config.rangeThinHistoryS,
    anchor.intervalAmbiguous ? config.rangeIntervalAmbiguousS : 0.0,
    anchor.rateMismatch ? config.rangeTagMismatchS : 0.0,
    anchor.rpeMismatch ? config.rangeTagMismatchS : 0.0,
  ];
  return Math.sqrt(terms.map((term) => term * term).reduce((sum, value) => sum + value, 0.0));
}
