// Add a test score (coach web app 2.17; decision 117): a coach types in a rower's result, saved as that rower's declared
// best, so it goes on the test board marked ENTERED, feeds their prediction and never counts as a PB.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DurationField } from "../../components/DurationField";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import { dayText } from "../rules/calendarRules";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { enteredTestKey, limitMessage, standardDistanceName, testChoices } from "./declaredBests";
import { clubTests, coachSetDeclaredBest, type ClubTestRow } from "./rowersService";

/** The earliest day a score can be dated (the database's rule). */
export const earliestDay = "2000-01-01";
/** The most metres typed (the database's limit is 100,000). */
const metresDigits = 6;

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

export interface AddTestScoreDialogProps {
  rowerId: string;
  rowerName: string;
  clubId: string;
  client?: SupabaseClient;
  /** Today, which is the default day and the last one allowed. */
  today: Date;
  /** Runs after the score is saved and before the dialog closes: the page reloads the rower's data and predictions. */
  onSaved: () => Promise<void>;
  onClose: () => void;
}

export function AddTestScoreDialog({ rowerId, rowerName, clubId, client, today, onSaved, onClose }: AddTestScoreDialogProps) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const [club, setClub] = useState<ClubTestRow[]>([]);
  const choices = useMemo(() => testChoices(club), [club]);
  const todayText = dayText(today);
  const [testKey, setTestKey] = useState("2k");
  const [timeMs, setTimeMs] = useState<number | null>(null);
  const [metres, setMetres] = useState("");
  const [day, setDay] = useState(todayText);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choice = choices.find((c) => c.key === testKey) ?? choices[0];
  const timed = choice.durationMs !== null;
  const metresNumber = metres === "" ? null : parseInt(metres, 10);
  const durationMs = timed ? choice.durationMs : timeMs === null ? null : Math.round(timeMs / 100) * 100;
  const distanceM = timed ? metresNumber : choice.distanceM;
  const typed = timed ? metres !== "" : timeMs !== null;
  const problem = typed ? limitMessage(timed ? distanceM : null, timed ? null : durationMs, day, earliestDay, todayText) : limitMessage(null, null, day, earliestDay, todayText);
  const complete = durationMs !== null && durationMs > 0 && distanceM !== null && distanceM > 0 && problem === null;
  // Only a typed score is a change: opening the form and leaving asks nothing.
  useUnsavedGuard(typed && !saved);

  const firstName = rowerName.split(" ")[0] || rowerName;
  const key = enteredTestKey(distanceM ?? 0, durationMs ?? 0);
  const standard = timed && distanceM !== null ? standardDistanceName(distanceM) : null;

  useEffect(() => {
    let current = true;
    clubTests(client ?? getSupabase(), clubId).then((rows) => {
      if (current) setClub(rows);
    });
    return () => {
      current = false;
    };
  }, [client, clubId]);

  // Focus goes to the Test choice, and back to what opened the dialog (if it is still there).
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    select.current?.focus();
    return () => {
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);

  // Escape and Tab are heard on the whole page while the dialog is open, so a click on the card behind or on the
  // dialog's own background doesn't let focus or Escape get away.
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !root.current) return;
      const items = [...root.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = root.current.contains(active);
      if (e.shiftKey && (active === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function save() {
    if (!complete || busy || durationMs === null || distanceM === null) return;
    setBusy(true);
    setError(null);
    try {
      await coachSetDeclaredBest(client ?? getSupabase(), rowerId, distanceM, durationMs, day);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t save the score.");
      setBusy(false);
      return;
    }
    flushSync(() => setSaved(true)); // a saved score closes without "Leave without saving?"
    try {
      await onSaved();
    } finally {
      onClose();
    }
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog ats" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>Add a test score</h2>
          <button type="button" className="pe-text-button" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        <p>
          {key !== null
            ? `${rowerName}’s score goes on the test board marked ENTERED and feeds their prediction. It replaces their best for this test and never counts as a PB.`
            : `Added to ${firstName}’s bests and counted in their prediction. Not on a test board. To replace it, delete the old score first.`}
        </p>
        <GroupedCard>
          <div className="grouped-row">
            <label className="grouped-row-label" htmlFor={`${heading}-test`}>Test</label>
            <span className="grouped-row-value">
              <select ref={select} id={`${heading}-test`} className="grouped-input" value={choice.key} onChange={(e) => setTestKey(e.target.value)}>
                {choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </span>
          </div>
          <div className="grouped-row">
            <span className="grouped-row-label">{timed ? "Metres" : "Time"}</span>
            <span className="grouped-row-value">
              {timed ? (
                <input
                  className="grouped-input num" type="text" inputMode="numeric" autoComplete="off" aria-label="Metres" placeholder="0"
                  value={metres === "" ? "" : parseInt(metres, 10).toLocaleString("en-GB")}
                  onChange={(e) => setMetres(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, metresDigits))}
                />
              ) : (
                <DurationField valueMs={timeMs} onChange={setTimeMs} allowsTenths label="Time" />
              )}
            </span>
          </div>
          {standard !== null && <p className="ats-note">This will count as their {standard}.</p>}
          <div className="grouped-row">
            <label className="grouped-row-label" htmlFor={`${heading}-date`}>Date</label>
            <span className="grouped-row-value">
              <input id={`${heading}-date`} className="grouped-input num" type="date" value={day} min={earliestDay} max={todayText}
                onChange={(e) => setDay(e.target.value)} />
            </span>
          </div>
        </GroupedCard>
        <div className="pe-dialog-buttons">
          <button type="button" className="pe-dialog-button" onClick={save} disabled={!complete || busy}>{busy ? "Saving…" : "Save"}</button>
          {problem !== null && <p className="cal-error" aria-live="polite">{problem}</p>}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
