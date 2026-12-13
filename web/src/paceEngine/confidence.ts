// Port of Confidence.swift (`_score_confidence`). The clamp cap is applied by the predictor, after this, as in the
// Python.

import { anchorTier, type Anchor } from "./anchorSelection";
import type { EngineConfig } from "./engineConfig";
import type { ConfidenceBand, ConfidenceFactor } from "./prediction";
import { formatFixed, pyG, pyMax } from "./pythonParity";
import { isMaximal } from "./tier";
import type { Session } from "./validation";

/** Base score by anchor tier and recency, less penalties, clamped to 5–95, then banded. */
export function scoreConfidence(
  anchor: Anchor,
  sessions: readonly Session[],
  targetDistance: number,
  spreadS: number,
  asOfDay: number,
  config: EngineConfig,
  fatigueExcess: number | null,
): { score: number; band: ConfidenceBand; factors: ConfidenceFactor[]; recommendations: string[] } {
  const factors: ConfidenceFactor[] = [];
  const recommendations: string[] = [];
  const daysAgo = asOfDay - anchor.day;
  const tier = anchorTier(anchor);

  let score: number;
  let label: string;
  if (anchor.tag === "AN" && daysAgo <= config.recentAnchorDays) {
    [score, label] = [90, "Recent all-out test piece"];
  } else if (anchor.tag === "TR" && daysAgo <= config.recentAnchorDays) {
    [score, label] = [80, "Recent race-pace work"];
  } else if (isMaximal(tier)) {
    [score, label] = [65, `${anchor.tag} anchor, ${daysAgo} days old`];
  } else if (anchor.tag === "AT") {
    [score, label] = [60, "Threshold work only"];
  } else if (anchor.tag === "UT1") {
    [score, label] = [42, "Low-intensity anchor only"];
  } else {
    [score, label] = [35, "Steady-state volume only"];
  }
  factors.push({ label, delta: score });

  if (!isMaximal(tier) || daysAgo > config.recentAnchorDays) {
    recommendations.push(
      "Log an all-out test piece (AN) or a hard race-pace effort (TR) in the next " +
        "two weeks to raise confidence.",
    );
  }

  const target = Math.trunc(targetDistance);
  const ratioLog2 = Math.abs(Math.log2(targetDistance / pyMax(anchor.effectiveDistanceM, 1e-9)));
  if (ratioLog2 > config.ratioSevereLog2) {
    factors.push({
      label: `Anchor distance is far from ${target}m (${formatFixed(ratioLog2, 1)} doublings apart)`,
      delta: -25,
    });
    score -= 25;
    recommendations.push(
      "Paul's Law is unreliable across this distance gap. A piece nearer " +
        `${target}m would sharply improve this prediction.`,
    );
  } else if (ratioLog2 > config.ratioWarnLog2) {
    factors.push({
      label: `Anchor distance differs from target by ${formatFixed(ratioLog2, 1)} doublings`,
      delta: -15,
    });
    score -= 15;
  }

  // Bests the rower typed in aren't logged sessions (v1.6, §5.16).
  const count = sessions.filter((session) => !session.declared).length;
  if (count < config.minSessionsMinimum) {
    factors.push({ label: `Only ${count} session(s) in the window`, delta: -20 });
    score -= 20;
  } else if (count < config.minSessionsComfortable) {
    factors.push({ label: `Only ${count} sessions in the window`, delta: -12 });
    score -= 12;
  }

  if (sessions.length > 0) {
    const lastSessionDays = sessions.reduce((least, session) => Math.min(least, asOfDay - session.day), Infinity);
    if (lastSessionDays > config.staleHistoryDays) {
      factors.push({ label: `No sessions logged in ${lastSessionDays} days`, delta: -10 });
      score -= 10;
      recommendations.push("Log recent sessions — this history has gone stale.");
    }
  }

  if (anchor.declared) {
    factors.push({
      label: "Based on a best you entered rather than one you logged",
      delta: -config.declaredAnchorPenalty,
    });
    score -= config.declaredAnchorPenalty;
    recommendations.push("Log an all-out piece in the app to replace the best you entered.");
  }

  if (anchor.rateMismatch) {
    factors.push({
      label:
        `Anchor stroke rate is outside the usual ${anchor.tag} range ` +
        `(${formatFixed(tier.rateLo, 0)}-${formatFixed(tier.rateHi, 0)} spm)`,
      delta: -10,
    });
    score -= 10;
    recommendations.push(
      "Check the intensity tag on the anchor session — the stroke rate does not " + `look like ${anchor.tag}.`,
    );
  }

  if (spreadS > config.tierSpreadToleranceS) {
    factors.push({ label: `Intensity zones disagree by ${formatFixed(spreadS, 1)}s per 500m`, delta: -10 });
    score -= 10;
    recommendations.push(
      "Your zones imply different fitness levels. Reviewing how sessions are tagged " +
        "would tighten every prediction.",
    );
  }

  if (anchor.intervalAmbiguous) {
    factors.push({ label: "Anchor may be an interval session with no rep distance recorded", delta: -15 });
    score -= 15;
    recommendations.push(
      "Record the rep distance on interval sessions — it is the single biggest " + "accuracy win available.",
    );
  }

  if (anchor.rpeMismatch) {
    const reported = anchor.rpe === null ? "" : ` (RPE ${formatFixed(anchor.rpe, 1)})`;
    factors.push({
      label:
        `Anchor effort${reported} doesn't match a typical ` +
        `${anchor.tag} session (RPE ${pyG(tier.rpeLo)}-${pyG(tier.rpeHi)})`,
      delta: -10,
    });
    score -= 10;
    recommendations.push(
      `The effort you reported doesn't look like ${anchor.tag}. Check the zone tag ` + "on that session.",
    );
  }

  if (fatigueExcess !== null && fatigueExcess > config.fatigueRpeExcess) {
    factors.push({
      label: "Recent sessions have felt harder than usual " + `(+${formatFixed(fatigueExcess, 1)} RPE)`,
      delta: -8,
    });
    score -= 8;
    recommendations.push(
      "Your recent sessions are feeling harder than their zones normally do. If " +
        "you're carrying fatigue, a test now would likely come in slower than this " +
        "prediction — a few easier days first would give a truer result.",
    );
  }

  score = Math.max(5, Math.min(95, score));
  let band: ConfidenceBand;
  if (score >= config.highThreshold) band = "High";
  else if (score >= config.mediumThreshold) band = "Medium";
  else band = "Low";
  return { score, band, factors, recommendations };
}
