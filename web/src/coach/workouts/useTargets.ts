// Each rower's target split, from the coach's own or today's predicted 2k (decision 51). Read apart from the scores, so a
// results table shows straight away and its targets follow.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { splitOf } from "../compare/compareRules";
import { loadRosterData, type RosterData } from "../predictions/rosterData";
import { defaultRunner, usePredictions, type PredictionRunner } from "../predictions/usePredictions";
import { parseDay } from "../rules/calendarRules";
import type { CoachWorkout, WorkoutPiece } from "../rules/calendarTypes";
import { targetSplitMs, zone } from "../rules/workoutRules";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export interface Targets {
  /** Still being worked out: a missing target may yet come. */
  pending: boolean;
  error: string | null;
  retry: () => void;
  /** Null without the coach's own split or a prediction to go by. */
  target: (workout: CoachWorkout, rowerId: string, piece: WorkoutPiece) => number | null;
}

/** `today` is the day the predictions are for, "YYYY-MM-DD". */
export function useTargets(clubId: string, today: string, o: { client?: SupabaseClient; runner?: PredictionRunner } = {}): Targets {
  const { client, runner = defaultRunner } = o;
  const [roster, setRoster] = useState<RosterData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const asOfs = useMemo(() => [parseDay(today) ?? new Date()], [today]);

  useEffect(() => {
    let current = true;
    setLoadError(null);
    loadRosterData(client ?? getSupabase(), clubId, asOfs[0]).then(
      (data) => current && setRoster(data),
      (e) => current && setLoadError(message(e)),
    );
    return () => {
      current = false;
    };
  }, [client, clubId, asOfs, tries]);

  const { predictions, error, settledFor } = usePredictions(roster, asOfs, runner);
  const ready = roster !== null && settledFor === roster && error === null;
  const target = useCallback((workout: CoachWorkout, rowerId: string, piece: WorkoutPiece) =>
    targetSplitMs(piece, zone(workout), ready ? splitOf(predictions.get(rowerId)?.get(today) ?? null) : null), [ready, predictions, today]);
  const failed = loadError ?? error;
  return {
    pending: !ready && failed === null,
    error: failed === null ? null : `Targets couldn’t be worked out. ${failed}`.trim(),
    retry: useCallback(() => setTries((n) => n + 1), []),
    target,
  };
}
