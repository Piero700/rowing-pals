// Port of EngineConfig.swift (`EngineConfig` in pace_engine.py). Every default identical to the Python; any change
// starts in pace_engine.py, never here alone.

import type { TierName } from "./tier";

/** One knot of the volume modifier: 30-day TRIMP-lite load → seconds added to the split. */
export interface LoadKnot {
  load: number;
  modifierSeconds: number;
}

/** `submaximal_anchor_method`: v1.7 "blend" (default), v1.6 "median", v1.0 "single_session". */
export type SubmaximalAnchorMethod = "blend" | "median" | "single_session";
/** v1.6 (§5.3): how AN/TR anchors are chosen — every all-out piece blended, or the single closest. */
export type MaximalAnchorMethod = "blend" | "closest_distance";
/** §5.20: the volume modifier's shape above maintenance. */
export type VolumeCurve = "per_doubling" | "knots";

export interface EngineConfig {
  windowDays: number;
  /** Seconds per 500m per doubling of distance. */
  paulConstant: number;
  /** The latent quantity's reference distance. */
  referenceDistanceM: number;
  /** Linear interpolation between knots, flat beyond the ends (SPEC.md §5.5). */
  loadKnots: LoadKnot[];
  floorSplitAtReference: number;
  ceilingSplit: number;
  highThreshold: number;
  mediumThreshold: number;
  recentAnchorDays: number;
  staleHistoryDays: number;
  minSessionsComfortable: number;
  minSessionsMinimum: number;
  tierSpreadToleranceS: number;
  ratioWarnLog2: number;
  ratioSevereLog2: number;
  /** An AN/TR session longer than this, with no declared rep distance, is probably intervals. */
  intervalSuspicionM: Partial<Record<TierName, number>>;
  splitMismatchTolerance: number;
  submaximalAnchorMethod: SubmaximalAnchorMethod;
  maximalAnchorMethod: MaximalAnchorMethod;
  blendDistanceHalvingLog2: number;
  blendRecencyHalfLifeDays: number;
  heldSplitFloor: boolean;
  declaredAnchorPenalty: number;
  // v1.7 seed values (SPEC.md §5.17–5.21).
  submaximalBlendHalfLifeDays: number;
  rateSensitivityS: number;
  rateMaxCorrectionS: number;
  steadyTrend: boolean;
  steadyTransferAtReference: number;
  steadyTransferPerDoubling: number;
  steadyTransferMin: number;
  steadyTransferMax: number;
  steadyGainCapS: number;
  steadyTrendMinPieces: number;
  steadySlowerFlagS: number;
  volumeCurve: VolumeCurve;
  loadGainFrom: number;
  loadGainPerDoublingS: number;
  loadGainCapS: number;
  volumeAfterMeasurement: boolean;
  personalPaul: boolean;
  personalPaulWindowDays: number;
  personalPaulHalfLifeDays: number;
  personalPaulPriorStrength: number;
  personalPaulMin: number;
  personalPaulMax: number;
  // Perceived effort (RPE)
  rpeSensitivity: number;
  rpeMaxCorrection: number;
  rpeContradictionPoints: number;
  fatigueWindowDays: number;
  fatigueRpeExcess: number;
  // Bodyweight. Concept2: Wf = (lbs / 270) ^ 0.222.
  weightAdjustExponent: number;
  weightAdjustReferenceLb: number;
  weightTrendSensitivity: number;
  weightTrendMinKg: number;
  // Cold-start population prior (fitted from Concept2 rankings medians, SPEC.md §7.6).
  priorReferenceAge: number;
  priorMale2kSeconds: number;
  priorFemale2kSeconds: number;
  priorMaleReferenceKg: number;
  priorFemaleReferenceKg: number;
  priorConfidenceNumeric: number;
  /** Age curve from the reference age up, as (age, fractional slowdown vs the reference age). */
  priorAgeCurve: { age: number; fraction: number }[];
  // Prediction range (v1.5, SPEC.md §5.13).
  rangeBaseSplitS: Partial<Record<TierName, number>>;
  rangePerStaleDayS: number;
  rangePerDoublingS: number;
  rangeSpreadShare: number;
  rangeThinHistoryS: number;
  rangeIntervalAmbiguousS: number;
  rangeTagMismatchS: number;
  rangeGainShare: number;
  rangeStaleShareWhenTracked: number;
  /** Reproduce the original v1.0 Step 3 arithmetic, for A/B measurement only. */
  legacyV1Formula: boolean;
}

/** `EngineConfig()`: a fresh copy of the reference calibration, optionally with some values changed. */
export function makeEngineConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return {
    windowDays: 30,
    paulConstant: 5.0,
    referenceDistanceM: 2000.0,
    loadKnots: [
      { load: 0.0, modifierSeconds: 3.0 },
      { load: 600.0, modifierSeconds: 0.0 },
      { load: 1800.0, modifierSeconds: 0.0 },
      { load: 3600.0, modifierSeconds: -1.5 },
    ],
    floorSplitAtReference: 82.0,
    ceilingSplit: 210.0,
    highThreshold: 75,
    mediumThreshold: 50,
    recentAnchorDays: 14,
    staleHistoryDays: 10,
    minSessionsComfortable: 6,
    minSessionsMinimum: 3,
    tierSpreadToleranceS: 6.0,
    ratioWarnLog2: 2.0,
    ratioSevereLog2: 3.0,
    intervalSuspicionM: { AN: 3000.0, TR: 10000.0 },
    splitMismatchTolerance: 0.02,
    submaximalAnchorMethod: "blend",
    maximalAnchorMethod: "blend",
    blendDistanceHalvingLog2: 1.0,
    blendRecencyHalfLifeDays: 14.0,
    heldSplitFloor: true,
    declaredAnchorPenalty: 10,
    submaximalBlendHalfLifeDays: 14.0,
    rateSensitivityS: 1.5,
    rateMaxCorrectionS: 4.5,
    steadyTrend: true,
    steadyTransferAtReference: 0.5,
    steadyTransferPerDoubling: 0.1,
    steadyTransferMin: 0.3,
    steadyTransferMax: 0.7,
    steadyGainCapS: 3.0,
    steadyTrendMinPieces: 2,
    steadySlowerFlagS: 0.5,
    volumeCurve: "per_doubling",
    loadGainFrom: 600.0,
    loadGainPerDoublingS: 0.75,
    loadGainCapS: 2.5,
    volumeAfterMeasurement: true,
    personalPaul: true,
    personalPaulWindowDays: 90,
    personalPaulHalfLifeDays: 60.0,
    personalPaulPriorStrength: 1.0,
    personalPaulMin: 2.5,
    personalPaulMax: 8.0,
    rpeSensitivity: 1.2,
    rpeMaxCorrection: 3.0,
    rpeContradictionPoints: 2.5,
    fatigueWindowDays: 7,
    fatigueRpeExcess: 1.5,
    weightAdjustExponent: 0.222,
    weightAdjustReferenceLb: 270.0,
    weightTrendSensitivity: 0.0,
    weightTrendMinKg: 1.5,
    priorReferenceAge: 27.0,
    priorMale2kSeconds: 418.6,
    priorFemale2kSeconds: 483.5,
    priorMaleReferenceKg: 82.0,
    priorFemaleReferenceKg: 68.0,
    priorConfidenceNumeric: 15,
    priorAgeCurve: [
      { age: 35.0, fraction: 0.0587 },
      { age: 45.0, fraction: 0.0892 },
      { age: 55.0, fraction: 0.119 },
      { age: 65.0, fraction: 0.1739 },
      { age: 75.0, fraction: 0.2652 },
      { age: 85.0, fraction: 0.4267 },
    ],
    rangeBaseSplitS: { AN: 0.75, TR: 1.0, AT: 1.5, UT1: 2.0, UT2: 2.25 },
    rangePerStaleDayS: 0.05,
    rangePerDoublingS: 0.75,
    rangeSpreadShare: 0.5,
    rangeThinHistoryS: 1.5,
    rangeIntervalAmbiguousS: 3.0,
    rangeTagMismatchS: 1.0,
    rangeGainShare: 0.5,
    rangeStaleShareWhenTracked: 0.5,
    legacyV1Formula: false,
    ...overrides,
  };
}

/** `EngineConfig.default`, the reference calibration. Read only: use `makeEngineConfig` to change a value. */
export const defaultEngineConfig: Readonly<EngineConfig> = Object.freeze(makeEngineConfig());
