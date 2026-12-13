// Port of Formatting.swift (`format_seconds` in pace_engine.py).

import { formatFixed, pyFloorDiv, pyRound } from "./pythonParity";

/**
 * Renders seconds as `m:ss.s`, or `h:mm:ss.s` past the hour. Null for null or non-finite.
 *
 * Quantises to 0.1 s BEFORE decomposing. Decomposing first and rounding the seconds field last renders 419.96 s as
 * "6:60.0" — the carry never reaches the minutes field.
 */
export function formatSeconds(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds)) return null;
  const sign = seconds < 0 ? "-" : "";
  let remaining = pyRound(Math.abs(seconds), 1);
  const hours = Math.trunc(pyFloorDiv(remaining, 3600));
  remaining -= hours * 3600;
  const minutes = Math.trunc(pyFloorDiv(remaining, 60));
  remaining -= minutes * 60;
  const tenths = formatFixed(remaining, 1).padStart(4, "0");
  if (hours !== 0) return `${sign}${hours}:${String(minutes).padStart(2, "0")}:${tenths}`;
  return `${sign}${minutes}:${tenths}`;
}
