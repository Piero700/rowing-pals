import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { DurationField } from "../../components/DurationField";
import { getSupabase } from "../../lib/supabase";
import { label as testLabel, problem as testProblem } from "../rules/clubTestRules";
import { useDialog } from "../shared/useDialog";
import type { ClubTestRow } from "../rowers/rowersService";
import { createClubTest } from "./clubService";

type Kind = "distance" | "time";
const HINTS: Record<Kind, string> = { distance: "A whole number of metres, e.g. 750 or 3000.", time: "Minutes and seconds, e.g. 20:00 or 0:30." };

/** "+ Add test" (AddClubTestView, decision 28): a club admin or above defines a distance, or a time typed like every time
 * in the app. The name is made from it ("750m", "3k", "20min", "30s") and checked against the standard tests and the club's
 * own before Add. `existing` is the club's tests already, so a duplicate is caught first. */
export function AddClubTestDialog({ existing, client, onAdded, onClose }: { existing: readonly ClubTestRow[]; client?: SupabaseClient; onAdded: () => Promise<void>; onClose: () => void }) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<Kind>("distance");
  const [metres, setMetres] = useState("");
  const [timeMs, setTimeMs] = useState<number | null>(null);
  // What is typed in the time box, so a time that cannot be read ("1:75") is told apart from an empty box.
  const [timeEntry, setTimeEntry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });

  const distanceM = kind === "distance" && metres !== "" ? parseInt(metres, 10) : null;
  const seconds = kind === "time" && timeMs !== null ? Math.trunc(timeMs / 1000) : null;
  const typed = kind === "distance" ? metres !== "" : timeEntry !== "";
  const unreadable = kind === "time" && timeEntry !== "" && timeMs === null;
  const problem = unreadable ? "That isn’t a time: minutes and seconds go up to 59." : testProblem(distanceM, seconds, existing);
  const name = testLabel(distanceM, seconds);

  function choose(next: Kind) {
    // A number in one unit means nothing in another.
    setKind(next);
    setMetres("");
    setTimeMs(null);
    setTimeEntry("");
    setError(null);
  }

  async function add() {
    if (problem !== null || busy) return;
    setBusy(true);
    setError(null);
    try {
      await createClubTest(client ?? getSupabase(), distanceM, seconds);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t add the test.");
      setBusy(false);
      return;
    }
    try {
      await onAdded();
    } finally {
      onClose();
    }
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>Add a club test</h2>
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
        </div>
        <p>Every member of your club will see it under Test results and can post to it.</p>
        <div className="ct-kind" role="group" aria-label="Kind of test">
          {(["distance", "time"] as const).map((k) => (
            <button key={k} type="button" className="cal-pill-button" aria-pressed={kind === k} onClick={() => choose(k)}>{k === "distance" ? "Distance" : "Time"}</button>
          ))}
        </div>
        <div className="cm-card">
          <div className="grouped-row">
            <span className="grouped-row-label">{kind === "distance" ? "Distance" : "Time"}</span>
            <span className="grouped-row-value">
              {kind === "distance" ? (
                <>
                  <input className="grouped-input num" type="text" inputMode="numeric" autoComplete="off" aria-label="Distance in metres" placeholder="2000" value={metres}
                    onChange={(e) => setMetres(e.target.value.replace(/\D/g, "").slice(0, 6))} />
                  <span className="cd-unit">m</span>
                </>
              ) : (
                <DurationField valueMs={timeMs} onChange={setTimeMs} onEntryChange={setTimeEntry} label="Time" placeholder="20:00" />
              )}
            </span>
          </div>
        </div>
        {typed && problem !== null ? (
          <p className="cal-error" aria-live="polite">{problem}</p>
        ) : name !== null ? (
          <p className="cal-note num">{`Shown as ${name}. Results rank by ${kind === "distance" ? "fastest time" : "furthest distance"}.`}</p>
        ) : (
          <p className="cal-note num">{HINTS[kind]}</p>
        )}
        {error && <p className="cal-error" role="alert">{error}</p>}
        <button type="button" className="pe-dialog-button" disabled={problem !== null || busy} onClick={() => void add()}>
          {busy ? "Adding…" : name ? `Add ${name} test` : "Add test"}
        </button>
      </div>
    </div>
  );
}
