// Add a test score (coach web app 2.17; decision 117): a coach types in a rower's result, saved as that rower's declared
// best, so it goes on the test board marked ENTERED, feeds their prediction and never counts as a PB.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DurationField } from "../../components/DurationField";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import { dayText } from "../rules/calendarRules";
import { LEAVE_WITHOUT_SAVING } from "../shared/useUnsavedGuard";
import { testChoices } from "./declaredBests";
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
  const [club, setClub] = useState<ClubTestRow[]>([]);
  const choices = useMemo(() => testChoices(club), [club]);
  const todayText = dayText(today);
  const [testKey, setTestKey] = useState("2k");
  const [timeMs, setTimeMs] = useState<number | null>(null);
  const [metres, setMetres] = useState("");
  const [day, setDay] = useState(todayText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finished = useRef(false);

  const choice = choices.find((c) => c.key === testKey) ?? choices[0];
  const timed = choice.durationMs !== null;
  const metresNumber = metres === "" ? null : parseInt(metres, 10);
  const durationMs = timed ? choice.durationMs : timeMs === null ? null : Math.round(timeMs / 100) * 100;
  const distanceM = timed ? metresNumber : choice.distanceM;
  const dayOk = day >= earliestDay && day <= todayText;
  const complete = durationMs !== null && durationMs > 0 && distanceM !== null && distanceM > 0 && dayOk;
  const dirty = timeMs !== null || metres !== "" || testKey !== "2k" || day !== todayText;

  useEffect(() => {
    let current = true;
    clubTests(client ?? getSupabase(), clubId).then((rows) => {
      if (current) setClub(rows);
    });
    return () => {
      current = false;
    };
  }, [client, clubId]);

  // Focus goes into the dialog and back to what opened it.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => opener?.focus?.();
  }, []);

  function close() {
    if (busy) return;
    if (dirty && !finished.current && !window.confirm(LEAVE_WITHOUT_SAVING)) return;
    onClose();
  }
  const closeRef = useRef(close);
  closeRef.current = close;

  // The browser's own leave warning while there are changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeRef.current();
      return;
    }
    if (e.key !== "Tab" || !root.current) return;
    const items = [...root.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !root.current.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !root.current.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }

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
    finished.current = true;
    try {
      await onSaved();
    } finally {
      onClose();
    }
  }

  return (
    <div className="pe-scrim" onKeyDown={onKeyDown}>
      <div ref={root} className="pe-dialog ats" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>Add a test score</h2>
          <button type="button" className="pe-text-button" onClick={close}>Cancel</button>
        </div>
        <p>{rowerName}’s score goes on the test board marked ENTERED and feeds their prediction. It never counts as a PB.</p>
        <GroupedCard>
          <div className="grouped-row">
            <label className="grouped-row-label" htmlFor={`${heading}-test`}>Test</label>
            <span className="grouped-row-value">
              <select id={`${heading}-test`} className="grouped-input" value={choice.key} onChange={(e) => setTestKey(e.target.value)}>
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
          {error && <p className="cal-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
