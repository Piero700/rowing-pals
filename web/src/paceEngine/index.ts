// The Pace Engine 1.7 ("anchor-impulse/1.7"), ported from Packages/PaceEngine (Swift) and PaceEngine/pace_engine.py.
// Pure logic: no React, no DOM, no clock, so it runs in a Web Worker (Task 2.2).

export { predict, schemaVersion } from "./pacePredictor";
export { makeEngineConfig, defaultEngineConfig } from "./engineConfig";
export type { EngineConfig, LoadKnot, MaximalAnchorMethod, SubmaximalAnchorMethod, VolumeCurve } from "./engineConfig";
export { makeSessionInput } from "./inputs";
export type { AthleteProfile, SessionInput } from "./inputs";
export { componentEntries } from "./prediction";
export type {
  AgeGraded,
  AnchorSummary,
  AthleteSummary,
  Components,
  ConfidenceBand,
  ConfidenceFactor,
  Diagnostics,
  Effort,
  Interpretation,
  Load,
  PersonalPaulSummary,
  Prediction,
  SteadySummary,
  WeightAdjusted,
} from "./prediction";
export { formatSeconds } from "./formatting";
export { agePerformanceFactor, weightAdjustmentFactor, zoneTargetSplit } from "./model";
export { normaliseRPE } from "./validation";
export { allTiers, isTierName, tierNamed, tierNames } from "./tier";
export type { Tier, TierName } from "./tier";
