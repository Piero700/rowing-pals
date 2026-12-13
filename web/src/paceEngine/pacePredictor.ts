// Port of PacePredictor.swift: `predict_test_piece`, `_population_estimate_result` and `_empty_result`.

import { anchorTier, selectAnchor } from "./anchorSelection";
import { scoreConfidence } from "./confidence";
import { diagnoseHistory } from "./diagnostics";
import { defaultEngineConfig, type EngineConfig } from "./engineConfig";
import { formatSeconds } from "./formatting";
import type { AthleteProfile, SessionInput } from "./inputs";
import { interpretation } from "./interpretation";
import {
  normaliseToReference,
  populationPrior2k,
  rawVolumeModifier,
  rollingLoad,
  rpeOffsetCorrection,
  steadyTransfer,
  weightTrendCorrection,
} from "./model";
import { fitPersonalPaul } from "./personalPaul";
import { emptyDiagnostics, emptyLoad, makeComponents, type Prediction } from "./prediction";
import { predictionRange } from "./predictionRange";
import {
  CalendarDays,
  firstMin,
  formatFixed,
  groupThousands,
  pyMax,
  pyMin,
  pyRepr,
  pyRound,
  pySum,
} from "./pythonParity";
import { measureSteadyChange } from "./steadyChange";
import { isMaximal } from "./tier";
import {
  athleteIsEmpty,
  dedupe,
  normaliseAthlete,
  normaliseSession,
  rpeDeviation,
  toFloat,
  type Athlete,
  type Session,
} from "./validation";

export const schemaVersion = "anchor-impulse/1.7";

/**
 * Predicts a test-piece split and total time from session-summary history.
 *
 * @param history logged sessions, in any order. Repeated ids keep the last copy.
 * @param targetDistance metres, positive.
 * @param asOf the evaluation day. Always passed in; the engine never reads the clock. It and every session date are
 *   read as calendar days on the local calendar (the browser's zone), as the iPhone uses `Calendar.current`.
 * @param config tunables; the default is the reference calibration.
 * @param athlete optional profile. Drives interpretation and the cold-start prior only.
 * @returns never fails on bad input — every failure is a null prediction (or a labelled population estimate) plus
 *   warnings and flags.
 */
export function predict(
  history: readonly SessionInput[],
  targetDistance: number,
  asOf: Date,
  config: Readonly<EngineConfig> = defaultEngineConfig,
  athlete: AthleteProfile | null = null,
): Prediction {
  const warnings: string[] = [];
  const flags: string[] = [];
  const profile = normaliseAthlete(athlete, warnings);

  const asOfDay = CalendarDays.number(asOf);
  const asOfISO = CalendarDays.iso(asOf);

  const target = toFloat(targetDistance);
  if (target === null || !(target > 0)) {
    return emptyResult(
      targetDistance,
      config,
      [...warnings, `Target distance must be a positive number, got ${pyRepr(targetDistance)}`],
      ["invalid_target_distance"],
    );
  }
  if (target < 100) {
    warnings.push(
      `Target of ${formatFixed(target, 0)}m is below the range Paul's Law was ` +
        "derived over; treat the result as indicative only",
    );
    flags.push("target_below_supported_range");
  }

  const rawSessions = dedupe(history, warnings, flags);
  const rawDays = rawSessions.map((raw) => CalendarDays.number(raw.date));

  let parsed: Session[] = [];
  rawSessions.forEach((raw, index) => {
    const session = normaliseSession(raw, index, rawDays[index], config, warnings);
    if (session !== null) parsed.push(session);
  });

  const future = parsed.filter((session) => session.day > asOfDay);
  if (future.length > 0) {
    warnings.push(`${future.length} session(s) dated after ${asOfISO} were ignored`);
    flags.push("future_dated_session");
    parsed = parsed.filter((session) => session.day <= asOfDay);
  }

  const cutoff = asOfDay - config.windowDays;
  const window = parsed.filter((session) => session.day >= cutoff);

  // --- Cold start and near-cold start -----------------------------------------------------------
  if (window.length === 0) {
    if (parsed.length > 0) {
      const newest = parsed.reduce((most, session) => Math.max(most, session.day), -Infinity);
      const staleDays = asOfDay - newest;
      warnings.push(
        `No sessions inside the ${config.windowDays}-day window; the most recent ` + `is ${staleDays} days old`,
      );
      flags.push("history_outside_window");
    } else {
      warnings.push("No usable sessions found");
      flags.push("cold_start");
    }
    // A population estimate only with NO rowing history at all: a stale real result is better evidence.
    if (!athleteIsEmpty(profile) && parsed.length === 0) {
      return populationEstimateResult(target, profile, config, warnings, flags, asOfISO);
    }
    return emptyResult(target, config, warnings, flags);
  }

  // v1.7: volume-only rows are training load and nothing else (§5.20). The rower's own Paul's Law reads their
  // all-out pieces over a longer look-back than the window (§5.21).
  const paceWindow = window.filter((session) => !session.volumeOnly);
  const personal = fitPersonalPaul(
    parsed.filter((session) => !session.volumeOnly),
    asOfDay,
    config,
  );
  const paul = personal.secondsPerDoubling;
  const anchor = selectAnchor(paceWindow, target, config, asOfDay, paul);
  if (anchor === null) {
    warnings.push("No session in the window qualified as an anchor");
    flags.push("no_anchor");
    return emptyResult(target, config, warnings, flags);
  }

  // Bests the rower typed in are evidence of fitness, not training: never load, sessions logged or recent effort.
  const training = paceWindow.filter((session) => !session.declared);
  const loadRows = window.filter((session) => !session.declared);
  const diagnostics = diagnoseHistory(rawSessions, rawDays, asOfDay, config);
  const spread = diagnostics.spreadSeconds;

  // --- Step 3: recover S2k from the anchor, then project to the target --------------------------
  const tier = anchorTier(anchor);
  let referenceSplit: number;
  let paulAdjustment: number;
  let intensityOffset: number;
  let baseSplit: number;
  let projection: number;
  let rpeCorrection: number;
  let rateCorrectionApplied: number;
  if (config.legacyV1Formula) {
    // The original v1.0 single-step formula, kept only so its divergence is measurable.
    referenceSplit = Number.NaN;
    paulAdjustment = config.paulConstant * Math.log2(target / pyMax(anchor.effectiveDistanceM, 1e-9));
    intensityOffset = -tier.offset;
    baseSplit = anchor.splitS + paulAdjustment + intensityOffset;
    projection = 0.0;
    flags.push("legacy_v1_formula_enabled");
    rpeCorrection = 0.0;
    rateCorrectionApplied = 0.0;
  } else {
    const recovered = normaliseToReference(anchor.splitS, anchor.effectiveDistanceM, tier, config, paul);
    referenceSplit = recovered.s2k;
    paulAdjustment = recovered.paulAdjustment;
    intensityOffset = recovered.intensityOffset;
    // Perceived effort refines where in its tier the anchor actually sat. A steady-zone blend carries its median
    // piece's corrections already (§5.17).
    rpeCorrection =
      anchor.rpeCorrection ??
      rpeOffsetCorrection(anchor.rpe, tier, anchor.rpeMismatch, config) * anchor.rpeCoverage;
    rateCorrectionApplied = anchor.rateCorrection;
    referenceSplit += rpeCorrection + rateCorrectionApplied;
    // A test piece is maximal by definition: project at full Paul weight — the rower's own Paul's Law when their
    // all-out pieces show it (v1.7, §5.21).
    projection = paul * Math.log2(target / config.referenceDistanceM);
    baseSplit = referenceSplit + projection;
  }

  // --- v1.7: steady rows since the newest all-out piece (§5.19) ---------------------------------
  // Only ever faster: an easy piece never drags the prediction slower than what the rower has held all-out
  // (decision 65). A slower steady split is flagged and advised on.
  const steady =
    config.legacyV1Formula || !isMaximal(tier) ? null : measureSteadyChange(paceWindow, anchor, config, paul);
  const transfer = steadyTransfer(target, config);
  let steadyGain = 0.0;
  if (steady !== null) {
    steadyGain = pyMax(-config.steadyGainCapS, pyMin(0.0, transfer * steady.changeS));
    if (steadyGain < 0) flags.push("steady_change_applied");
    else if (transfer * steady.changeS >= config.steadySlowerFlagS) flags.push("steady_pace_slower");
  }
  baseSplit += steadyGain;
  if (personal.fitted) flags.push("personal_paul_law");

  // --- Bodyweight trend (off by default) --------------------------------------------------------
  const trend = weightTrendCorrection(window, anchor, baseSplit, config);
  if (
    trend.anchorWeight !== null &&
    trend.currentWeight !== null &&
    Math.abs(trend.currentWeight - trend.anchorWeight) >= config.weightTrendMinKg
  ) {
    flags.push(trend.correction === 0.0 ? "weight_change_not_applied" : "weight_trend_applied");
  }
  baseSplit += trend.correction;

  // --- Fatigue read from RPE (confidence and advice only, never pace) ---------------------------
  const fatigueCutoff = asOfDay - config.fatigueWindowDays;
  const recentRated = training.filter(
    (session) => session.day >= fatigueCutoff && session.rpe !== null && !session.rpeMismatch,
  );
  const fatigueExcess =
    recentRated.length >= 2 ? pySum(recentRated.map(rpeDeviation)) / recentRated.length : null;
  if (fatigueExcess !== null && fatigueExcess > config.fatigueRpeExcess) flags.push("elevated_recent_effort");
  if (anchor.rpeMismatch) flags.push("anchor_tag_rpe_mismatch");

  // --- Step 4: volume modifier, damped by how much history it rests on --------------------------
  // v1.7 (§5.20): every minute counts, volume-only rows included; above maintenance the gain is per doubling.
  // With an all-out anchor only training after the newest all-out piece can make the prediction faster, and a
  // measured steady change replaces that faster side, so one improvement isn't counted twice.
  const load = rollingLoad(loadRows);
  const rawModifier = rawVolumeModifier(load, config);
  let afterShare = 1.0;
  const measuredDay = anchor.measuredDay;
  if (rawModifier < 0 && config.volumeAfterMeasurement && measuredDay !== null && isMaximal(tier)) {
    if (steady !== null) {
      afterShare = 0.0;
    } else {
      const after = rollingLoad(loadRows.filter((session) => session.day > measuredDay));
      afterShare = load > 0 ? after / load : 0.0;
    }
  }
  const loadConfidence = pyMin(1.0, training.length / config.minSessionsComfortable);
  const volumeModifier = rawModifier * afterShare * loadConfidence;
  if (loadConfidence < 1.0) flags.push("load_estimate_damped");
  let modelledSplit = baseSplit + volumeModifier;

  // --- v1.6: never slower than a split already held for longer (§5.15) --------------------------
  let heldAdjustment = 0.0;
  let heldPiece: Session | null = null;
  if (config.heldSplitFloor && !config.legacyV1Formula) {
    const longer = paceWindow.filter((session) => session.effectiveDistanceM >= target && !session.intervalAmbiguous);
    // min by (split, -day): the fastest, then the newest.
    const best = firstMin(
      longer,
      (lhs, rhs) => lhs.splitS < rhs.splitS || (lhs.splitS === rhs.splitS && lhs.day > rhs.day),
    );
    if (best !== null && best.splitS < modelledSplit) {
      heldAdjustment = best.splitS - modelledSplit;
      modelledSplit = best.splitS;
      heldPiece = best;
      flags.push("raised_to_held_split");
    }
  }

  // --- Clamps -----------------------------------------------------------------------------------
  const floor = config.floorSplitAtReference + config.paulConstant * Math.log2(target / config.referenceDistanceM);
  let finalSplit = modelledSplit;
  if (modelledSplit < floor) {
    finalSplit = floor;
    flags.push("clamped_to_physiological_floor");
    warnings.push(
      "The model produced a split faster than world-record pace and has been clamped. " +
        "This usually means a mis-tagged session or a mis-entered distance.",
    );
  } else if (modelledSplit > config.ceilingSplit) {
    finalSplit = config.ceilingSplit;
    flags.push("clamped_to_ceiling");
    warnings.push("The model produced an implausibly slow split and has been clamped.");
  }

  if (anchor.intervalAmbiguous) flags.push("interval_structure_ambiguous");
  if (anchor.rateMismatch) flags.push("anchor_tag_rate_mismatch");
  if (spread > config.tierSpreadToleranceS) flags.push("tier_disagreement");

  const confidence = scoreConfidence(anchor, paceWindow, target, spread, asOfDay, config, fatigueExcess);
  if (flags.includes("steady_pace_slower")) {
    confidence.recommendations.push(
      "Your steady rows are slower than around your last all-out piece. If you're " +
        "tired, a test now may come in slower than this prediction.",
    );
  }
  if (heldPiece !== null) {
    const what = heldPiece.declared ? "best you entered" : "piece";
    const metres = Math.trunc(pyRound(heldPiece.effectiveDistanceM, 0));
    confidence.recommendations.unshift(
      `You've already held ${formatSeconds(heldPiece.splitS) ?? ""} /500m for ` +
        `${groupThousands(metres)}m ` +
        `(your ${what} on ${CalendarDays.iso(heldPiece.date)}), so this prediction is at least that fast.`,
    );
  }

  // A clamped result is physiologically impossible input: cap it at Low and say why.
  if (finalSplit !== modelledSplit) {
    const capped = Math.min(confidence.score, config.mediumThreshold - 1);
    if (capped < confidence.score) {
      confidence.factors.push({
        label: "Prediction hit a physiological limit — check the anchor session for " + "a typo or wrong zone",
        delta: capped - confidence.score,
      });
      confidence.score = capped;
    }
    confidence.band = "Low";
    confidence.recommendations.push(
      "One of your sessions produced an impossible result. Check the distance, time " +
        "and zone on your most recent hard session.",
    );
  }

  const totalTime = (finalSplit * target) / 500.0;
  const ratedCount = window.filter((session) => session.rpe !== null).length;
  const splitRange = predictionRange(
    anchor,
    target,
    spread,
    diagnostics.tiersRepresented,
    loadConfidence,
    asOfDay,
    config,
    personal.doubtShare,
    steady !== null,
    steadyGain,
    volumeModifier,
  );
  const measuredPiece = measuredDay === null ? undefined : paceWindow.find((session) => session.day === measuredDay);
  const measuredOn = measuredPiece === undefined ? null : CalendarDays.iso(measuredPiece.date);

  return {
    schemaVersion,
    generatedForDate: asOfISO,
    targetDistanceM: pyRound(target, 1),
    predictedSplitSeconds: pyRound(finalSplit, 2),
    predictedSplitFormatted: formatSeconds(finalSplit),
    predictedTotalTimeSeconds: pyRound(totalTime, 2),
    predictedTotalTimeFormatted: formatSeconds(totalTime),
    predictedSplitRangeSeconds: pyRound(splitRange, 2),
    predictedTotalTimeRangeSeconds: pyRound((splitRange * target) / 500.0, 2),
    confidenceScore: confidence.band,
    confidenceNumeric: confidence.score,
    confidenceFactors: confidence.factors,
    anchor: {
      tier: anchor.tag,
      sessionIds: anchor.sessionIds,
      date: CalendarDays.iso(anchor.date),
      daysAgo: asOfDay - anchor.day,
      splitSeconds: pyRound(anchor.splitS, 2),
      splitFormatted: formatSeconds(anchor.splitS),
      effectiveDistanceM: pyRound(anchor.effectiveDistanceM, 1),
      method: anchor.method,
      rpe: anchor.rpe === null ? null : pyRound(anchor.rpe, 1),
      declared: anchor.declared,
    },
    load: {
      trimpLite: pyRound(load, 1),
      sessionCount: training.length,
      windowDays: config.windowDays,
      rawModifierSeconds: pyRound(rawModifier, 2),
      loadConfidence: pyRound(loadConfidence, 2),
      afterMeasurementShare: pyRound(afterShare, 2),
      modifierSeconds: pyRound(volumeModifier, 2),
    },
    personalPaul: { secondsPerDoubling: pyRound(paul, 2), fitted: personal.fitted, pieces: personal.pieces },
    steady:
      steady === null
        ? null
        : {
            changeSeconds: pyRound(steady.changeS, 2),
            transfer: pyRound(transfer, 2),
            piecesBefore: steady.piecesBefore,
            piecesAfter: steady.piecesAfter,
            zones: steady.zones,
            measuredOn,
          },
    components: makeComponents({
      anchorSplit: pyRound(anchor.splitS, 2),
      paulAdjustment: pyRound(paulAdjustment, 2),
      intensityOffset: pyRound(intensityOffset, 2),
      rpeCorrection: pyRound(rpeCorrection, 2),
      rateCorrection: pyRound(rateCorrectionApplied, 2),
      twoKEquivalent: Number.isNaN(referenceSplit) ? null : pyRound(referenceSplit, 2),
      projectionToTarget: pyRound(projection, 2),
      weightTrendCorrection: pyRound(trend.correction, 2),
      steadyChangeAdjustment: pyRound(steadyGain, 2),
      volumeModifier: pyRound(volumeModifier, 2),
      heldSplitAdjustment: pyRound(heldAdjustment, 2),
      clampAdjustment: pyRound(finalSplit - modelledSplit, 2),
    }),
    estimateBasis: null,
    effort: {
      sessionsWithRpe: ratedCount,
      anchorRpe: anchor.rpe === null ? null : pyRound(anchor.rpe, 1),
      recentRpeExcess: fatigueExcess === null ? null : pyRound(fatigueExcess, 2),
    },
    athlete: {
      age: profile.age,
      sex: profile.sex,
      weightKg: profile.weightKg,
      bodyweightAtAnchorKg: trend.anchorWeight,
      usedInPrediction: trend.correction !== 0.0,
    },
    interpretation: interpretation(finalSplit, target, profile, config),
    diagnostics,
    flags,
    warnings,
    recommendations: confidence.recommendations,
  };
}

/** `_population_estimate_result`: a demographic estimate for a user with no history at all, shaped so a UI cannot
 *  mistake it for a prediction. */
function populationEstimateResult(
  target: number,
  profile: Athlete,
  config: EngineConfig,
  warnings: string[],
  baseFlags: string[],
  asOfISO: string,
): Prediction {
  const prior = populationPrior2k(profile, config);
  const s2k = prior.seconds / 4.0;
  const projection = config.paulConstant * Math.log2(target / config.referenceDistanceM);
  const split = pyMin(pyMax(s2k + projection, config.floorSplitAtReference + projection), config.ceilingSplit);
  const total = (split * target) / 500.0;
  const flags = [...baseFlags, "population_estimate", "prior_from_concept2_rankings"];
  if (profile.sex === null) flags.push("sex_neutral_prior");

  return {
    schemaVersion,
    generatedForDate: asOfISO,
    targetDistanceM: pyRound(target, 1),
    predictedSplitSeconds: pyRound(split, 2),
    predictedSplitFormatted: formatSeconds(split),
    predictedTotalTimeSeconds: pyRound(total, 2),
    predictedTotalTimeFormatted: formatSeconds(total),
    predictedSplitRangeSeconds: null,
    predictedTotalTimeRangeSeconds: null,
    confidenceScore: "Population Estimate",
    confidenceNumeric: config.priorConfidenceNumeric,
    confidenceFactors: [
      {
        label: "No training data — estimate is based on people like you, not on you",
        delta: config.priorConfidenceNumeric,
      },
    ],
    anchor: null,
    load: emptyLoad(config.windowDays),
    personalPaul: null,
    steady: null,
    components: makeComponents({
      twoKEquivalent: pyRound(s2k, 2),
      projectionToTarget: pyRound(projection, 2),
      population2kSeconds: pyRound(prior.seconds, 2),
    }),
    estimateBasis: prior.notes,
    effort: { sessionsWithRpe: 0, anchorRpe: null, recentRpeExcess: null },
    athlete: { age: profile.age, sex: profile.sex, weightKg: profile.weightKg, bodyweightAtAnchorKg: null,
      usedInPrediction: true },
    interpretation: interpretation(split, target, profile, config),
    diagnostics: emptyDiagnostics(),
    flags,
    warnings,
    recommendations: [
      "This is a starting estimate from population data. Log a few sessions — " +
        "ideally one hard effort — and it will be replaced by a prediction built " +
        "from your own rowing.",
    ],
  };
}

/** `_empty_result`: the honest no-prediction response. Never a guessed number. */
function emptyResult(targetDistance: number, config: EngineConfig, warnings: string[], flags: string[]): Prediction {
  const target = toFloat(targetDistance);
  return {
    schemaVersion,
    generatedForDate: null,
    targetDistanceM: target !== null && target > 0 ? pyRound(target, 1) : null,
    predictedSplitSeconds: null,
    predictedSplitFormatted: null,
    predictedTotalTimeSeconds: null,
    predictedTotalTimeFormatted: null,
    predictedSplitRangeSeconds: null,
    predictedTotalTimeRangeSeconds: null,
    confidenceScore: "Insufficient Data",
    confidenceNumeric: 0,
    confidenceFactors: [],
    anchor: null,
    load: emptyLoad(config.windowDays),
    personalPaul: null,
    steady: null,
    components: makeComponents(),
    estimateBasis: null,
    effort: { sessionsWithRpe: 0, anchorRpe: null, recentRpeExcess: null },
    athlete: null,
    interpretation: null,
    diagnostics: emptyDiagnostics(),
    flags,
    warnings,
    recommendations: ["Log a few sessions — ideally including one hard effort — to unlock predictions."],
  };
}
