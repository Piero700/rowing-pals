import { splitOf } from "@/lib/format";

export type Rep = { number: number; timeMs: number; distanceM: number; splitMs: number; rate: number | null };
export type RepColumns = { is_interval: boolean | null; rep_times_ms: number[] | null; rep_distances_m: number[] | null; rep_rates: number[] | null; distance_m: number; time_ms: number };

/** The reps of an interval piece, only when every one is there and they add up to the piece. */
export function repsOf(piece: RepColumns): Rep[] {
  const times = piece.rep_times_ms;
  const distances = piece.rep_distances_m;
  if (!piece.is_interval || !times || !distances || times.length !== distances.length) return [];
  if ([...times, ...distances].some((value) => value <= 0)) return [];
  const all = times.map((timeMs, index): Rep => {
    const rate = piece.rep_rates?.[index] ?? 0;
    return { number: index + 1, timeMs, distanceM: distances[index], splitMs: splitOf(timeMs, distances[index]), rate: rate > 0 ? rate : null };
  });
  const plan = planOf(all, piece.distance_m);
  let shown = all;
  if (plan && all.length > plan.count) {
    // Screens that overlap can hold a rep twice.
    const seen = new Set<number>();
    shown = all
      .filter((rep) => rep.distanceM === plan.distanceM && !seen.has(rep.timeMs) && seen.add(rep.timeMs))
      .slice(0, plan.count)
      .map((rep, index) => ({ ...rep, number: index + 1 }));
  }
  return addUp(shown, piece) ? shown : [];
}

function addUp(reps: readonly Rep[], piece: RepColumns): boolean {
  if (reps.length === 0) return false;
  const total = (pick: (rep: Rep) => number) => reps.reduce((sum, rep) => sum + pick(rep), 0);
  if (piece.distance_m > 0 && total((rep) => rep.distanceM) === piece.distance_m) return true;
  return piece.time_ms > 0 && Math.abs(total((rep) => rep.timeMs) - piece.time_ms) <= 100 * reps.length;
}

/** "8 × 500m" when most reps are one distance and it divides the piece. */
function planOf(reps: readonly Rep[], pieceM: number): { distanceM: number; count: number } | null {
  const counts = new Map<number, number>();
  reps.forEach((rep) => counts.set(rep.distanceM, (counts.get(rep.distanceM) ?? 0) + 1));
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (!top || top[1] * 2 <= reps.length || pieceM % top[0] !== 0) return null;
  const count = pieceM / top[0];
  return count > 1 ? { distanceM: top[0], count } : null;
}

export const fastestOf = (reps: readonly Rep[]): Rep | null => reps.reduce<Rep | null>((best, rep) => (best && best.splitMs <= rep.splitMs ? best : rep), null);
