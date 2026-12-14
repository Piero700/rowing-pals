import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { SeriesChoice } from "../calendar/SeriesChoice";
import type { CoachWorkout } from "../rules/calendarTypes";
import { whenText } from "../rules/workoutRules";
import { deleteWorkout, loadWorkout } from "./workoutService";

/** Stands in for a workout's results page until Task 4.3 builds it: what it is, Edit and Delete. */
export function WorkoutResultsPlaceholder({
  workoutId, client, onChanged,
}: { workoutId: string; client?: SupabaseClient; onChanged: () => void }) {
  const navigate = useNavigate();
  const [workout, setWorkout] = useState<CoachWorkout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [retries, setRetries] = useState(0);

  useEffect(() => {
    let current = true;
    setWorkout(null);
    setError(null);
    loadWorkout(client ?? getSupabase(), workoutId).then(
      (w) => current && setWorkout(w),
      (e) => current && setError(`Couldn’t load this workout. ${e instanceof Error ? e.message : ""}`.trim()),
    );
    return () => {
      current = false;
    };
  }, [workoutId, client, retries]);

  async function remove() {
    setAsking(false);
    try {
      await deleteWorkout(client ?? getSupabase(), workoutId);
      onChanged();
      navigate(links.workouts);
    } catch (e) {
      setError(`Couldn’t delete the workout. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }

  return (
    <section className="coach-page pe-page">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!workout && !error && <p className="form-notice" aria-busy="true">Loading…</p>}
      {!workout && error && <button type="button" className="cal-pill-button" onClick={() => setRetries((n) => n + 1)}>Try again</button>}
      {workout && (
        <>
          <h2 className="wk-title num">{workout.title}</h2>
          <p className="form-notice num">{whenText(workout)}</p>
          <div className="wk-actions">
            <Link className="cal-pill-button" to={links.editWorkout(workout.id)}>Edit</Link>
            <button type="button" className="bt-delete" onClick={() => setAsking(true)}>Delete</button>
          </div>
        </>
      )}
      {asking && workout && (
        <SeriesChoice title={`Delete ${workout.title}?`} message="It comes off the list, and off every rower’s Feed."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </section>
  );
}
