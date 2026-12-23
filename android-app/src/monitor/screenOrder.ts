import { overlapLength } from "./joinRows";
import type { MonitorRow } from "./monitorRow";

/*
 * A port of the iPhone's ScreenOrder.swift: one workout's screens put in order however they were added. Row numbers
 * decide, then running metres or time, then overlapping rows, then when each photo was taken, then the order added.
 */

export type Screen = { rows: MonitorRow[]; takenAt?: number | null };

/** Above this many, every ordering isn't tried: they go by time taken. */
const MAX_TO_SEARCH = 6;

export function screenOrder(screens: Screen[], isInterval: boolean): number[] {
  const indices = screens.map((_, i) => i);
  if (screens.length < 2) return indices;
  const byValue = (values: number[]) => [...indices].sort((a, b) => values[a] - values[b] || a - b);

  if (screens.every((s) => s.rows.length > 0 && s.rows.every((r) => r.number != null))) {
    return byValue(screens.map((s) => Math.min(...s.rows.map((r) => r.number!))));
  }
  if (!isInterval) {
    const starts = screens.map((s) => runningStart(s.rows));
    if (starts.every((s) => s != null && s.kind === starts[0]?.kind)) return byValue(starts.map((s) => s!.from));
  }
  if (screens.length > MAX_TO_SEARCH) {
    return [...indices].sort((a, b) => {
      const [first, second] = [screens[a].takenAt, screens[b].takenAt];
      return first != null && second != null && first !== second ? first - second : a - b;
    });
  }
  return bestPermutation(screens, indices);
}

function runningStart(rows: MonitorRow[]): { kind: "distanceM" | "timeMs"; from: number } | null {
  if (rows.length < 2) return null;
  for (const kind of ["distanceM", "timeMs"] as const) {
    const values = rows.map((r) => r[kind]);
    if (values.every((v, i) => v != null && (i === 0 || v > values[i - 1]!))) return { kind, from: values[0]! };
  }
  return null;
}

/** One overlapping row counts for more than any number of photos in time order, which beats any number in the order added. */
function bestPermutation(screens: Screen[], indices: number[]): number[] {
  const n = screens.length;
  const overlap = screens.map((a, i) => screens.map((b, j) => (i === j ? 0 : overlapLength(a.rows, b.rows))));
  const timeWeight = (n * (n - 1)) / 2 + 1;
  const overlapWeight = timeWeight * timeWeight;
  const score = (order: number[]) => {
    let total = 0;
    order.forEach((a, i) => {
      if (i + 1 < n) total += overlap[a][order[i + 1]] * overlapWeight;
      for (const b of order.slice(i + 1)) {
        const [first, second] = [screens[a].takenAt, screens[b].takenAt];
        if (first != null && second != null && first < second) total += timeWeight;
        if (a < b) total += 1;
      }
    });
    return total;
  };
  let best = indices;
  let bestScore = score(best);
  for (const order of permutations(indices)) {
    const value = score(order);
    if (value > bestScore) [best, bestScore] = [order, value];
  }
  return best;
}

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
}
