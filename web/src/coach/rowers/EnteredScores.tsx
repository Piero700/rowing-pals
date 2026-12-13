// The test scores coaches typed in for a rower (decision 117), each with Delete (a rower without an iPhone asks their coach).
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { parseDay } from "../rules/calendarRules";
import { bestLabel, bestValue } from "./declaredBests";
import { dayMonth } from "./dayMonth";
import { coachDeleteDeclaredBest, type DeclaredBestRow } from "./rowersService";

export function EnteredScores(
  { bests, rowerName, client, onChanged }: { bests: readonly DeclaredBestRow[]; rowerName: string; client: SupabaseClient; onChanged: () => void },
) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(best: DeclaredBestRow) {
    const what = `${bestLabel(best.distanceM, best.timeMs)} ${bestValue(best.distanceM, best.timeMs)}`;
    if (!window.confirm(`Delete ${rowerName}’s ${what}? It comes off the test board and their prediction.`)) return;
    setBusy(best.id);
    setError(null);
    try {
      await coachDeleteDeclaredBest(client, best.id);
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
          const when = parseDay(best.setOn);
          return (
            <li key={best.id} className="rp-entered">
              <div>
                <div className="rp-test-label num">{label}</div>
                <div className="rc-meta num">{when ? dayMonth(when) : best.setOn} · Entered by a coach</div>
              </div>
              <span className="rp-test-value num">{bestValue(best.distanceM, best.timeMs)}</span>
              <button type="button" className="pe-text-button rp-entered-delete" disabled={busy !== null}
                aria-label={`Delete ${label} score`} onClick={() => remove(best)}>Delete</button>
            </li>
          );
        })}
      </ul>
      {error && <p className="cal-error" role="alert">{error}</p>}
    </>
  );
}
