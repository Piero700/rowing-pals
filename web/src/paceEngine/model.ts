// Port of Model.swift: `_normalise_to_reference`, `_interpolate`, `_rolling_load`, `_rpe_offset_correction`,
// `weight_adjustment_factor`, `_age_penalty_fraction`, `age_performance_factor`, `_population_prior_2k` and
// `_weight_trend_correction`.

import type { Anchor } from "./anchorSelection";
import { defaultEngineConfig, type EngineConfig, type LoadKnot } from "./engineConfig";
import { formatSeconds } from "./formatting";
import { firstMin, formatSigned, pyG, pyMax, pyMin, pySum, stableSorted } from "./pythonParity";
import { isMaximal, rateMid, rpeMid, tierNamed, type Tier, type TierName } from "./tier";
import { durationMinutes, sessionTier, type Athlete, type Session } from "./validation";

/** Inverts the session model to recover the athlete's maximal 2000m split:
 *  S2k = observed − w_T × 5 × log2(d / ref_T) − g_T. Returns the signed contributions actually applied. */
export function normaliseToReference(
  split: number,
  effectiveDistanceM: number,
  tier: Tier,
  config: EngineConfig,
  paul: number | null = null,
): { s2k: number; paulAdjustment: number; intensityOffset: number } {
  if (!(effectiveDistanceM > 0)) throw new Error("effective distance must be positive");
  const ratio = effectiveDistanceM / tier.refDistanceM;
  const paulAdjustment = -tier.paulWeight * paulFor(tier, config, paul) * Math.log2(ratio);
  const intensityOffset = -tier.offset;
  return { s2k: split + paulAdjustment + intensityOffset, paulAdjustment, intensityOffset };
}

/** `_paul_for` (v1.7, §5.21): the rower's own seconds per doubling for the all-out zones; steady zones keep the seed. */
export function paulFor(tier: Tier, config: EngineConfig, paul: number | null): number {
  if (paul !== null && isMaximal(tier)) return paul;
  return config.paulConstant;
}

/** `_rate_correction` (v1.7, §5.18): seconds to ADD to a steady piece's 2k equivalent for its rate. */
export function rateCorrection(rate: number | null, tier: Tier, config: EngineConfig): number {
  if (rate === null || isMaximal(tier)) return 0.0;
  const raw = config.rateSensitivityS * (rate - rateMid(tier));
  return pyMax(-config.rateMaxCorrectionS, pyMin(config.rateMaxCorrectionS, raw));
}

/** `_piece_two_k` (v1.7): one piece's own 2k equivalent — inversion, RPE and rate. */
export function pieceTwoK(session: Session, config: EngineConfig, paul: number | null): number {
  const tier = sessionTier(session);
  const reference = normaliseToReference(session.splitS, session.effectiveDistanceM, tier, config, paul).s2k;
  return (
    reference +
    rpeOffsetCorrection(session.rpe, tier, session.rpeMismatch, config) +
    rateCorrection(session.strokeRate, tier, config)
  );
}

/** `_steady_transfer` (v1.7, §5.19): the share of a steady-split change that carries over to the target. */
export function steadyTransfer(targetDistance: number, config: EngineConfig): number {
  const raw =
    config.steadyTransferAtReference +
    config.steadyTransferPerDoubling * Math.log2(targetDistance / config.referenceDistanceM);
  return pyMax(config.steadyTransferMin, pyMin(config.steadyTransferMax, raw));
}

/** `_raw_volume_modifier` (§5.5, v1.7 §5.20): the knots up to `loadGainFrom`, then a gain per doubling, capped. */
export function rawVolumeModifier(load: number, config: EngineConfig): number {
  if (config.volumeCurve === "knots" || load <= config.loadGainFrom) return interpolate(config.loadKnots, load);
  const gain = config.loadGainPerDoublingS * Math.log2(load / config.loadGainFrom);
  return -pyMin(config.loadGainCapS, gain);
}

/** Piecewise-linear interpolation with flat extrapolation beyond the end knots. */
export function interpolate(knots: readonly LoadKnot[], x: number): number {
  // `sorted(knots)` sorts the (x, y) tuples.
  const points = stableSorted(
    knots,
    (lhs, rhs) => lhs.load < rhs.load || (lhs.load === rhs.load && lhs.modifierSeconds < rhs.modifierSeconds),
  );
  if (points.length === 0) return 0.0;
  const first = points[0];
  const last = points[points.length - 1];
  if (x <= first.load) return first.modifierSeconds;
  if (x >= last.load) return last.modifierSeconds;
  for (let index = 0; index + 1 < points.length; index += 1) {
    const { load: x0, modifierSeconds: y0 } = points[index];
    const { load: x1, modifierSeconds: y1 } = points[index + 1];
    if (x0 <= x && x <= x1) {
      if (x1 === x0) return y1;
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return last.modifierSeconds;
}

/** TRIMP-lite: duration in minutes times the tier's intensity multiplier, summed. */
export function rollingLoad(sessions: readonly Session[]): number {
  return pySum(sessions.map((session) => durationMinutes(session) * sessionTier(session).load));
}

/** Seconds to ADD to the recovered S2k given how hard the anchor felt. 0 when RPE is absent, when it contradicts the
 *  tag, and always for AN (an all-out test is the measurement itself). */
export function rpeOffsetCorrection(
  rpe: number | null,
  tier: Tier,
  rpeMismatch: boolean,
  config: EngineConfig,
): number {
  if (rpe === null || rpeMismatch || tier.name === "AN") return 0.0;
  const raw = config.rpeSensitivity * (rpe - rpeMid(tier));
  return pyMax(-config.rpeMaxCorrection, pyMin(config.rpeMaxCorrection, raw));
}

/** Concept2's published weight factor: Wf = (lbs / 270) ^ 0.222; corrected time = actual × Wf. Null for a weight
 *  that isn't positive (the Python raises). */
export function weightAdjustmentFactor(
  weightKg: number,
  config: Readonly<EngineConfig> = defaultEngineConfig,
): number | null {
  if (!(weightKg > 0)) return null;
  const pounds = weightKg * 2.2046226218;
  return Math.pow(pounds / config.weightAdjustReferenceLb, config.weightAdjustExponent);
}

/** Fractional slowdown in expected 2k time relative to the reference age: the FITTED curve from the reference age
 *  up (the last segment's slope past the last knot); below it, the SEED rule. */
export function agePenaltyFraction(
  age: number,
  referenceAge: number,
  curve: readonly { age: number; fraction: number }[],
): number {
  if (age < referenceAge) {
    if (age >= 18.0) {
      const span = pyMax(referenceAge - 18.0, 1e-9);
      return (0.06 * (referenceAge - age)) / span;
    }
    return 0.06 + 0.025 * (18.0 - age);
  }
  const points = [{ age: referenceAge, fraction: 0.0 }, ...curve];
  if (points.length < 2) return 0.0;
  for (let index = 0; index + 1 < points.length; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (age <= end.age) {
      return start.fraction + ((end.fraction - start.fraction) * (age - start.age)) / pyMax(end.age - start.age, 1e-9);
    }
  }
  const start = points[points.length - 2];
  const end = points[points.length - 1];
  return end.fraction + ((end.fraction - start.fraction) * (age - end.age)) / pyMax(end.age - start.age, 1e-9);
}

/** `zone_target_split` (§5.14): the split an athlete whose 2k split is `twoKSplit` should row in `zone` over
 *  `distanceM` — the model of §2 run forwards. */
export function zoneTargetSplit(
  twoKSplit: number,
  zone: TierName,
  distanceM: number,
  config: Readonly<EngineConfig> = defaultEngineConfig,
): number {
  const tier = tierNamed(zone);
  return twoKSplit + tier.paulWeight * config.paulConstant * Math.log2(distanceM / tier.refDistanceM) + tier.offset;
}

/** Multiplier on expected 2k time relative to the reference age; 1.0 when unknown. */
export function agePerformanceFactor(
  age: number | null,
  config: Readonly<EngineConfig> = defaultEngineConfig,
): number {
  if (age === null) return 1.0;
  return 1.0 + agePenaltyFraction(age, config.priorReferenceAge, config.priorAgeCurve);
}

/** A population estimate of 2k time in seconds, from demographics alone, with notes explaining each adjustment.
 *  Used ONLY when there is no training history at all. */
export function populationPrior2k(athlete: Athlete, config: EngineConfig): { seconds: number; notes: string[] } {
  const notes: string[] = [];
  let base: number;
  let referenceKg: number;

  if (athlete.sex === "male") {
    base = config.priorMale2kSeconds;
    referenceKg = config.priorMaleReferenceKg;
    notes.push(`male population baseline ${formatSeconds(base) ?? ""} (Concept2 rankings median, ages 19-29)`);
  } else if (athlete.sex === "female") {
    base = config.priorFemale2kSeconds;
    referenceKg = config.priorFemaleReferenceKg;
    notes.push(`female population baseline ${formatSeconds(base) ?? ""} (Concept2 rankings median, ages 19-29)`);
  } else {
    base = (config.priorMale2kSeconds + config.priorFemale2kSeconds) / 2.0;
    referenceKg = (config.priorMaleReferenceKg + config.priorFemaleReferenceKg) / 2.0;
    notes.push(`sex-neutral population baseline ${formatSeconds(base) ?? ""} (wider uncertainty)`);
  }

  // Comparing different people is what the Concept2 formula is for, so full strength here.
  if (athlete.weightKg !== null) {
    const scale = Math.pow(referenceKg / athlete.weightKg, config.weightAdjustExponent);
    base *= scale;
    notes.push(
      `weight ${pyG(athlete.weightKg)}kg vs reference ${pyG(referenceKg)}kg (${formatSigned((scale - 1) * 100, 1)}%)`,
    );
  }

  if (athlete.age !== null) {
    const factor = agePerformanceFactor(athlete.age, config);
    base *= factor;
    notes.push(`age ${pyG(athlete.age)} (${formatSigned((factor - 1) * 100, 1)}%)`);
  }

  return { seconds: base, notes };
}

/** Seconds per 500m to add for bodyweight change since the anchor, from DATED session weigh-ins only (nearest the
 *  anchor day, and the most recent). */
export function weightTrendCorrection(
  window: readonly Session[],
  anchor: Anchor,
  baseSplit: number,
  config: EngineConfig,
): { correction: number; anchorWeight: number | null; currentWeight: number | null } {
  const weighed = stableSorted(
    window.filter((session) => session.bodyweightKg !== null),
    (lhs, rhs) => lhs.day < rhs.day,
  );
  const nearest = firstMin(weighed, (lhs, rhs) => Math.abs(lhs.day - anchor.day) < Math.abs(rhs.day - anchor.day));
  const latest = weighed.length > 0 ? weighed[weighed.length - 1] : null;
  if (nearest === null || latest === null || nearest.bodyweightKg === null || latest.bodyweightKg === null) {
    return { correction: 0.0, anchorWeight: null, currentWeight: null };
  }
  const anchorWeight = nearest.bodyweightKg;
  const currentWeight = latest.bodyweightKg;

  if (config.weightTrendSensitivity === 0.0 || Math.abs(currentWeight - anchorWeight) < config.weightTrendMinKg) {
    return { correction: 0.0, anchorWeight, currentWeight };
  }

  const ratio = Math.pow(currentWeight / anchorWeight, -config.weightAdjustExponent);
  const correction = baseSplit * (ratio - 1.0) * config.weightTrendSensitivity;
  return { correction, anchorWeight, currentWeight };
}
