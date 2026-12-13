// Port of Prediction.swift: the engine's output, mirroring SPEC.md §6. Field names as in Swift (camelCase); a value
// Swift leaves nil is null here.

import type { TierName } from "./tier";

/** `confidence_score`. The app keys UI off these exact strings. */
export type ConfidenceBand = "High" | "Medium" | "Low" | "Population Estimate" | "Insufficient Data";

export interface ConfidenceFactor {
  label: string;
  delta: number;
}

export interface AnchorSummary {
  tier: TierName;
  sessionIds: string[];
  date: string;
  daysAgo: number;
  splitSeconds: number;
  splitFormatted: string | null;
  effectiveDistanceM: number;
  method: string;
  rpe: number | null;
  /** v1.6: the piece that weighs most is a best the rower typed in. */
  declared: boolean | null;
}

export interface Load {
  trimpLite: number;
  sessionCount: number;
  windowDays: number;
  rawModifierSeconds: number;
  loadConfidence: number;
  /** v1.7 (§5.20): the share of a faster modifier that applies; 0 when a measured steady change replaces it. */
  afterMeasurementShare: number;
  modifierSeconds: number;
}

export function emptyLoad(windowDays: number): Load {
  return { trimpLite: 0.0, sessionCount: 0, windowDays, rawModifierSeconds: 0.0, loadConfidence: 0.0,
    afterMeasurementShare: 0.0, modifierSeconds: 0.0 };
}

/** v1.7 (§5.21): the rower's own Paul's Law, or the seed 5.0 when their all-out pieces can't show one. */
export interface PersonalPaulSummary {
  secondsPerDoubling: number;
  fitted: boolean;
  pieces: number;
}

/** v1.7 (§5.19): steady rows since the newest all-out piece. */
export interface SteadySummary {
  /** After minus before, 2k-equivalent seconds per 500m (negative = faster). */
  changeSeconds: number;
  /** The share of it that carries to the target. */
  transfer: number;
  piecesBefore: number;
  piecesAfter: number;
  zones: TierName[];
  measuredOn: string | null;
}

/** Reads top to bottom as the arithmetic: anchor + paul + offset + rpe + rate = 2k equivalent; then + projection +
 *  weight + steady + volume + held + clamp = predicted split. A population estimate fills only the population,
 *  2k-equivalent and projection lines. */
export interface Components {
  anchorSplit: number | null;
  paulAdjustment: number | null;
  intensityOffset: number | null;
  rpeCorrection: number | null;
  /** v1.7 (§5.18): a steady anchor piece's rate, read back to its zone's usual rate. */
  rateCorrection: number | null;
  twoKEquivalent: number | null;
  projectionToTarget: number | null;
  weightTrendCorrection: number | null;
  /** v1.7 (§5.19): steady rows since the newest all-out piece; never positive. */
  steadyChangeAdjustment: number | null;
  volumeModifier: number | null;
  /** v1.6: how far the split was brought down to one already held for longer (§5.15). */
  heldSplitAdjustment: number | null;
  clampAdjustment: number | null;
  population2kSeconds: number | null;
}

/** The components' output names (Swift's `CodingKeys`), in arithmetic order. */
const componentKeys: readonly [keyof Components, string][] = [
  ["anchorSplit", "anchor_split"],
  ["paulAdjustment", "paul_adjustment"],
  ["intensityOffset", "intensity_offset"],
  ["rpeCorrection", "rpe_correction"],
  ["rateCorrection", "rate_correction"],
  ["twoKEquivalent", "two_k_equivalent"],
  ["projectionToTarget", "projection_to_target"],
  ["weightTrendCorrection", "weight_trend_correction"],
  ["steadyChangeAdjustment", "steady_change_adjustment"],
  ["volumeModifier", "volume_modifier"],
  ["heldSplitAdjustment", "held_split_adjustment"],
  ["clampAdjustment", "clamp_adjustment"],
  ["population2kSeconds", "population_2k_seconds"],
];

export function makeComponents(values: Partial<Components> = {}): Components {
  return {
    anchorSplit: null, paulAdjustment: null, intensityOffset: null, rpeCorrection: null, rateCorrection: null,
    twoKEquivalent: null, projectionToTarget: null, weightTrendCorrection: null, steadyChangeAdjustment: null,
    volumeModifier: null, heldSplitAdjustment: null, clampAdjustment: null, population2kSeconds: null,
    ...values,
  };
}

/** `Components.entries`: the lines present, in arithmetic order, keyed by their output names. */
export function componentEntries(components: Components): { key: string; value: number }[] {
  const entries: { key: string; value: number }[] = [];
  for (const [field, key] of componentKeys) {
    const value = components[field];
    if (value !== null) entries.push({ key, value });
  }
  return entries;
}

export interface Effort {
  sessionsWithRpe: number;
  anchorRpe: number | null;
  recentRpeExcess: number | null;
}

export interface AthleteSummary {
  age: number | null;
  sex: string | null;
  weightKg: number | null;
  bodyweightAtAnchorKg: number | null;
  /** False unless the weight-trend term fired: age and sex never shape the number. */
  usedInPrediction: boolean;
}

export interface WeightAdjusted {
  factor: number;
  totalTimeSeconds: number;
  totalTimeFormatted: string | null;
  splitFormatted: string | null;
  method: string;
}

export interface AgeGraded {
  factor: number;
  referenceAge: number;
  totalTimeSeconds: number;
  totalTimeFormatted: string | null;
  splitFormatted: string | null;
  method: string;
}

export interface Interpretation {
  /** A weight-class comparison: not for leaderboards or public views without sign-off. */
  weightAdjusted: WeightAdjusted | null;
  /** Seed curve: indicative only. */
  ageGraded: AgeGraded | null;
  notes: string[];
}

export interface Diagnostics {
  twoKEquivalentByTier: Record<string, number>;
  twoKEquivalentFormatted: Record<string, string> | null;
  spreadSeconds: number;
  tiersRepresented: number;
  warnings: string[];
}

export function emptyDiagnostics(): Diagnostics {
  return { twoKEquivalentByTier: {}, twoKEquivalentFormatted: null, spreadSeconds: 0.0, tiersRepresented: 0,
    warnings: [] };
}

export interface Prediction {
  schemaVersion: string;
  generatedForDate: string | null;
  targetDistanceM: number | null;
  predictedSplitSeconds: number | null;
  predictedSplitFormatted: string | null;
  predictedTotalTimeSeconds: number | null;
  predictedTotalTimeFormatted: string | null;
  /** ± around the predicted split and total time, seconds (§5.13); null for a population estimate or none. */
  predictedSplitRangeSeconds: number | null;
  predictedTotalTimeRangeSeconds: number | null;
  confidenceScore: ConfidenceBand;
  confidenceNumeric: number;
  confidenceFactors: ConfidenceFactor[];
  anchor: AnchorSummary | null;
  load: Load;
  /** v1.7: null for a population estimate or no prediction. */
  personalPaul: PersonalPaulSummary | null;
  /** v1.7: null when steady rows since the newest all-out piece weren't measured. */
  steady: SteadySummary | null;
  components: Components;
  /** Population estimates only: how each adjustment was made. */
  estimateBasis: string[] | null;
  effort: Effort;
  athlete: AthleteSummary | null;
  interpretation: Interpretation | null;
  diagnostics: Diagnostics;
  /** API: the app keys UI off these exact spellings. */
  flags: string[];
  warnings: string[];
  recommendations: string[];
}
