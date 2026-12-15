// Where things go on the predicted 2k chart. Pure: numbers in, numbers out.
import { OVER_TIME_CHART as C } from "../tokens";

/** "7:05" from seconds. */
export const clock = (seconds: number): string => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** The gridlines for these times, fastest first: round ones (7:00, 7:10, 7:20) with every time between the first and last. */
export function timeGrid(seconds: readonly number[]): number[] {
  let low = Math.min(...seconds);
  let high = Math.max(...seconds);
  if (high - low < 1) {
    low -= C.minSpanSeconds;
    high += C.minSpanSeconds;
  }
  const lines = (step: number) => {
    const first = Math.floor(low / step);
    return Array.from({ length: Math.ceil(high / step) - first + 1 }, (_, i) => (first + i) * step);
  };
  const step = C.gridSteps.find((s) => lines(s).length <= C.gridMax) ?? C.gridSteps[C.gridSteps.length - 1];
  return lines(step);
}

/** Which of `count` days get a date: as many as fit, spaced evenly back from the last, and never fewer than four when
 *  there are four. */
export function datedDays(count: number, width: number): number[] {
  if (count < 2) return count === 1 ? [0] : [];
  const fits = Math.ceil((count * C.dateWidth) / Math.max(width, 1));
  const every = Math.max(1, Math.min(fits, Math.floor((count - 1) / 3) || 1));
  const shown: number[] = [];
  for (let i = count - 1; i >= 0; i -= every) shown.unshift(i);
  return shown;
}

/** Names nudged apart so none sits on another, and kept between `top` and `bottom`. */
export function spread(ends: readonly { id: string; y: number }[], spacing: number, top: number, bottom: number): Map<string, number> {
  const sorted = [...ends].sort((a, b) => a.y - b.y);
  const ys: number[] = [];
  for (const e of sorted) ys.push(Math.max(e.y, ys.length > 0 ? ys[ys.length - 1] + spacing : top));
  for (let i = ys.length - 1, limit = bottom; i >= 0; i -= 1) {
    ys[i] = Math.min(ys[i], limit);
    limit = ys[i] - spacing;
  }
  return new Map(sorted.map((e, i) => [e.id, ys[i]]));
}
