// Port of Features/Coaching/Boats/CrewRules.swift (+ CrewBoatViewModel.predictedTime): each seated rower's
// predicted 2k, and the scale that draws the boat bigger on a wide screen (decisions 113, 114, 118).

import { CREW_POINTS_PER_METRE_MAX, RACE } from "../tokens";
import type { BoatType } from "./boatType";
import { raceBoatGeometry } from "../boats/drawing/raceBoatGeometry";

/** "7:01" from the Pace Engine's 2k time in seconds; null with no prediction. */
export function predictedTime(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined) return null;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Each seated rower's predicted 2k ("7:01") by seat; a rower with no prediction has none. */
export function seatTimes(seats: ReadonlyMap<number, string>, predictions: ReadonlyMap<string, number>): Map<number, string> {
  const times = new Map<number, string>();
  for (const [seat, person] of seats) {
    const text = predictedTime(predictions.get(person));
    if (text !== null) times.set(seat, text);
  }
  return times;
}

/**
 * The scale (points per metre) that makes the crewing drawing fill `width`, never below the phone's crewing scale
 * and never past the cap (a pair is centred, not stretched).
 */
export function fittedPointsPerMetre(width: number, type: BoatType): number {
  const low = RACE.crewPointsPerMetre;
  const high = CREW_POINTS_PER_METRE_MAX;
  // The drawing's width is linear in the scale: water at both ends + the hull's metres x scale.
  const one = raceBoatGeometry(type, 1).boatWidth;
  const two = raceBoatGeometry(type, 2).boatWidth;
  const metres = two - one;
  if (!(metres > 0)) return low;
  const fitted = (width - (one - metres)) / metres;
  return Math.min(Math.max(fitted, low), high);
}
