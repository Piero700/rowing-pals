// The test scores coaches typed in for a rower (decision 117), each with Delete (a rower without an iPhone asks their coach).
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { parseDay } from "../rules/calendarRules";
import { bestLabel, bestValue, enteredTestKey } from "./declaredBests";
import { dayMonth } from "./dayMonth";
import { coachDeleteDeclaredBest, type DeclaredBestRow } from "./rowersService";

/** "14 Sep", with the year when it isn't this year ("14 Sep 2025"). */
function dayText(setOn: string, today: Date): string {
  const when = parseDay(setOn);
  if (!when) return setOn;
  return when.getFullYear() === today.getFullYear() ? dayMonth(when) : `${dayMonth(when)} ${when.getFullYear()}`;
}

export function EnteredScores(
  { bests, rowerName, today, client, onChanged }:
  { bests: readonly DeclaredBestRow[]; rowerName: string; today: Date; client: SupabaseClient; onChanged: () => void },
) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<DeclaredBestRow | null>(null);

  async function remove(best: DeclaredBestRow) {
    setAsking(null);
    setBusy(best.id);
    setError(null);
    try {
      await coachDeleteDeclaredBest(client, best.id);
      setBusy(null);
      onChanged();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t delete the score.");
      setBusy(null);
    }
  }

  return (
    <>
      <ul className="rp-card rp-tests">
        {bests.map((best) => {
          const label = bestLabel(best.distanceM, best.timeMs);
          const when = dayText(best.setOn, today);
          return (
            <li key={best.id} className="rp-entered">
              <div>
                <div className="rp-test-label num">{label}</div>
                <div className="rc-meta num">{when} · Entered by a coach</div>
              </div>
              <span className="rp-test-value num">{bestValue(best.distanceM, best.timeMs)}</span>
              <button type="button" className="pe-text-button rp-entered-delete" disabled={busy !== null}
                aria-label={`Delete ${label} score from ${when}`} onClick={() => setAsking(best)}>Delete</button>
            </li>
          );
        })}
      </ul>
      {error && <p className="cal-error" role="alert">{error}</p>}
      {asking && (
        <SeriesChoice
          title={`Delete ${rowerName}’s ${bestLabel(asking.distanceM, asking.timeMs)} ${bestValue(asking.distanceM, asking.timeMs)}?`}
          message={enteredTestKey(asking.distanceM, asking.timeMs) !== null
            ? "It comes off the test board and their prediction."
            : "It comes out of their bests and their prediction."}
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove(asking) }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(null)} />
      )}
    </>
  );
}
