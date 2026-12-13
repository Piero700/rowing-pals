// Port of PersonalPaul.swift (`PersonalPaul` and `_personal_paul`, v1.7, SPEC.md §5.21).

import type { EngineConfig } from "./engineConfig";
import { pyMax, pyMin, pySum } from "./pythonParity";
import { isContinuous, type Session } from "./validation";

/** The rower's own Paul's Law: how many seconds per 500m they slow per doubling of distance, fitted to their
 *  continuous all-out pieces, or the seed when those can't show it. */
export interface PersonalPaul {
  secondsPerDoubling: number;
  fitted: boolean;
  pieces: number;
  /** Weighted spread of the pieces' distances, doublings². */
  spreadDoublings2: number;
  /** How much of the per-doubling range doubt is left (§5.13): 1 unfitted, less with evidence. */
  doubtShare: number;
}

/** `_personal_paul`: weighted least squares of split on log2(distance / 2000) across the rower's continuous all-out
 *  pieces over `personalPaulWindowDays` (each halving in weight every `personalPaulHalfLifeDays`), shrunk towards
 *  the seed `paulConstant` with a prior worth `personalPaulPriorStrength` doublings² of spread, within [min, max].
 *  Pieces at one distance only can't show a fade: the seed stands. */
export function fitPersonalPaul(sessions: readonly Session[], asOfDay: number, config: EngineConfig): PersonalPaul {
  const seed: PersonalPaul = { secondsPerDoubling: config.paulConstant, fitted: false, pieces: 0,
    spreadDoublings2: 0.0, doubtShare: 1.0 };
  if (!config.personalPaul) return seed;
  const pieces = sessions.filter((session) => {
    const age = asOfDay - session.day;
    return (
      session.tag === "AN" && !session.volumeOnly && isContinuous(session) &&
      age >= 0 && age <= config.personalPaulWindowDays
    );
  });
  const unfitted: PersonalPaul = { ...seed, pieces: pieces.length };
  if (pieces.length < 2) return unfitted;

  const weights = pieces.map((piece) => Math.pow(0.5, (asOfDay - piece.day) / config.personalPaulHalfLifeDays));
  const xs = pieces.map((piece) => Math.log2(piece.effectiveDistanceM / config.referenceDistanceM));
  const ys = pieces.map((piece) => piece.splitS);
  const total = pySum(weights);
  const xBar = pySum(weights.map((w, i) => w * xs[i])) / total;
  const yBar = pySum(weights.map((w, i) => w * ys[i])) / total;
  const sxx = pySum(weights.map((w, i) => w * Math.pow(xs[i] - xBar, 2)));
  if (!(sxx >= 1e-6)) return unfitted;
  const sxy = pySum(weights.map((w, i) => w * (xs[i] - xBar) * (ys[i] - yBar)));
  const prior = config.personalPaulPriorStrength;
  let slope = (sxy + prior * config.paulConstant) / (sxx + prior);
  slope = pyMax(config.personalPaulMin, pyMin(config.personalPaulMax, slope));
  return { secondsPerDoubling: slope, fitted: true, pieces: pieces.length, spreadDoublings2: sxx,
    doubtShare: Math.sqrt(prior / (sxx + prior)) };
}
