// Port of the portable part of Features/Coaching/Boats/CrewRules.swift (+ CrewBoatViewModel.predictedTime):
// each seated rower's predicted 2k. `fittedPointsPerMetre` scales the iPhone's SwiftUI boat drawing
// (RaceBoatGeometry, Tokens) and has no web counterpart.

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
