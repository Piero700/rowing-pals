import { splitFor, type Rep } from "@/log/draft";
import { typedMs } from "@/log/typing";
import { rankedResults, type Test } from "@/log/tests";

/** One rep as typed. Its rate stays as the monitor gave it. */
export type TypedRep = { id: number; time: string; metres: string; rate: number };
export type PostedSplits = { segmentId: string; isInterval: boolean; isRanked: boolean; reps: Rep[]; tests: readonly Test[] };

/** The rep's numbers, or null while its time or metres is missing. */
export function repIn({ time, metres, rate }: TypedRep): Rep | null {
  const timeMs = typedMs(time);
  const distanceM = Number(metres);
  return timeMs && distanceM > 0 ? { timeMs, distanceM, rate } : null;
}

/** What `correct_turns_session` takes. The database checks the results against the reps. */
export function correction(sessionId: string, { segmentId, isInterval, isRanked, tests }: PostedSplits, reps: readonly Rep[]) {
  const whole = isInterval ? { distanceM: 0, timeMs: 0 } : reps[0];
  const ranked = isRanked ? rankedResults([{ pieceId: segmentId, label: "main", distanceM: whole.distanceM, timeMs: whole.timeMs, isInterval, reps }], tests) : [];
  return {
    p_session: sessionId, p_rep_times_ms: reps.map((rep) => rep.timeMs), p_rep_distances_m: reps.map((rep) => rep.distanceM), p_rep_rates: reps.map((rep) => rep.rate),
    p_results: ranked.map((result) => ({
      segment_id: result.pieceId, distance_key: result.key, distance_m: result.distanceM, time_ms: result.timeMs, split_ms: splitFor(result.distanceM, result.timeMs),
      is_duration_based: tests.find((test) => test.key === result.key)?.durationMs !== null,
    })),
  };
}
