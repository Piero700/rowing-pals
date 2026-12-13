// Port of Diagnostics.swift (`diagnose_history`).

import { tierRPE, weightedMedian } from "./anchorSelection";
import type { EngineConfig } from "./engineConfig";
import { formatSeconds } from "./formatting";
import type { SessionInput } from "./inputs";
import { normaliseToReference, rateCorrection, rpeOffsetCorrection } from "./model";
import { fitPersonalPaul } from "./personalPaul";
import type { Diagnostics } from "./prediction";
import { firstMin, pyRound } from "./pythonParity";
import { allTiers, isMaximal, type TierName } from "./tier";
import { durationMinutes, normaliseSession, type Session } from "./validation";

/**
 * An independent 2000m-equivalent from each tier present. Both a confidence input (the spread) and the calibration
 * harness of SPEC.md §6.2.
 *
 * Like the Python, this re-reads the whole de-duplicated history — future-dated rows included — and applies its own
 * window. Estimates are rounded to 2 dp BEFORE the spread is taken, and the predictor compares that rounded spread
 * with the tolerance, so the order of rounding is kept.
 */
export function diagnoseHistory(
  history: readonly SessionInput[],
  days: readonly number[],
  asOfDay: number,
  config: EngineConfig,
): Diagnostics {
  const warnings: string[] = [];
  // v1.7: volume-only rows never carry pace; the rower's own Paul's Law reads every all-out piece up to today.
  const parsed: Session[] = [];
  history.forEach((raw, index) => {
    const session = normaliseSession(raw, index, days[index], config, warnings);
    if (session !== null && session.day <= asOfDay && !session.volumeOnly) parsed.push(session);
  });
  const sessions = parsed.filter((session) => session.day >= asOfDay - config.windowDays);
  const paul = fitPersonalPaul(parsed, asOfDay, config).secondsPerDoubling;

  const estimates: { tag: TierName; value: number }[] = [];
  for (const tier of allTiers) {
    const candidates = sessions.filter((session) => session.tag === tier.name);
    if (candidates.length === 0) continue;

    let reference: number;
    if (isMaximal(tier)) {
      // Best effort represents the tier; a slow rep set is not evidence of a ceiling.
      const representative = firstMin(candidates, (lhs, rhs) => lhs.splitS < rhs.splitS);
      if (representative === null) continue;
      reference =
        normaliseToReference(representative.splitS, representative.effectiveDistanceM, tier, config, paul).s2k +
        rpeOffsetCorrection(representative.rpe, tier, representative.rpeMismatch, config);
    } else {
      // v1.7: each piece's own 2k equivalent (RPE scaled by the zone's rated coverage, rate corrected), then the
      // duration-weighted median — the prediction path's model.
      const coverage = tierRPE(candidates).coverage;
      reference = weightedMedian(
        candidates.map((session) => {
          const s2k = normaliseToReference(session.splitS, session.effectiveDistanceM, tier, config).s2k;
          const rpe = rpeOffsetCorrection(session.rpe, tier, session.rpeMismatch, config) * coverage;
          const rate = rateCorrection(session.strokeRate, tier, config);
          return { value: s2k + rpe + rate, weight: durationMinutes(session) };
        }),
      );
    }
    estimates.push({ tag: tier.name, value: pyRound(reference, 2) });
  }

  let spread = 0.0;
  if (estimates.length > 1) {
    const values = estimates.map((estimate) => estimate.value);
    spread = values.reduce((a, b) => Math.max(a, b)) - values.reduce((a, b) => Math.min(a, b));
  }

  const byTier: Record<string, number> = {};
  const formatted: Record<string, string> = {};
  for (const estimate of estimates) {
    byTier[estimate.tag] = estimate.value;
    const text = formatSeconds(estimate.value);
    if (text !== null) formatted[estimate.tag] = text;
  }
  return {
    twoKEquivalentByTier: byTier,
    twoKEquivalentFormatted: formatted,
    spreadSeconds: pyRound(spread, 2),
    tiersRepresented: estimates.length,
    warnings,
  };
}
