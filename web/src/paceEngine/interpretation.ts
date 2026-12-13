// Port of Interpretation.swift (`_interpretation`): comparable scores DERIVED from the prediction, never fed back
// into it (SPEC.md §2.1).

import type { EngineConfig } from "./engineConfig";
import { formatSeconds } from "./formatting";
import { agePerformanceFactor, weightAdjustmentFactor } from "./model";
import type { Interpretation } from "./prediction";
import { pyRound } from "./pythonParity";
import type { Athlete } from "./validation";

export function interpretation(
  split: number,
  targetDistance: number,
  athlete: Athlete,
  config: EngineConfig,
): Interpretation {
  const total = (split * targetDistance) / 500.0;
  const block: Interpretation = { weightAdjusted: null, ageGraded: null, notes: [] };

  const factor = athlete.weightKg === null ? null : weightAdjustmentFactor(athlete.weightKg, config);
  if (factor !== null) {
    const adjusted = total * factor;
    block.weightAdjusted = {
      factor: pyRound(factor, 4),
      totalTimeSeconds: pyRound(adjusted, 2),
      totalTimeFormatted: formatSeconds(adjusted),
      splitFormatted: formatSeconds((adjusted / targetDistance) * 500.0),
      method: "Concept2: Wf = (lbs / 270) ^ 0.222",
    };
  }

  if (athlete.age !== null) {
    const ageFactor = agePerformanceFactor(athlete.age, config);
    const graded = total / ageFactor;
    block.ageGraded = {
      factor: pyRound(ageFactor, 4),
      referenceAge: config.priorReferenceAge,
      totalTimeSeconds: pyRound(graded, 2),
      totalTimeFormatted: formatSeconds(graded),
      splitFormatted: formatSeconds((graded / targetDistance) * 500.0),
      method: "fitted to Concept2 rankings medians (2025-26), not an official standard",
    };
    block.notes.push(
      "Age grading follows the median ranked 2k at each age, from rowers who chose " +
        "to log a ranked result. Treat it as indicative, not an official standard.",
    );
  }

  return block;
}
