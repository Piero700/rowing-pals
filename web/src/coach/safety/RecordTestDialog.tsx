// Record a swim test… (decision 137, draft G): tick a whole group at once, e.g. everyone at Tuesday's pool session, pick
// the day and which test, and save through record_safety_test.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getSupabase } from "../../lib/supabase";
import { dayText } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { useDialog } from "../shared/useDialog";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { TEST_NAMES, type SafetyTest } from "./safetyRules";
import { message, recordSafetyTest } from "./safetyService";
import "./safety.css";
import { radioKeys, radioTabIndex } from "../shared/radioKeys";

export interface RecordPerson {
  id: string;
  name: string;
  /** "Novice men", shown beside the name. */
  group?: string;
}

export interface RecordTestDialogProps {
  people: readonly RecordPerson[];
  /** Ticked when it opens. */
  picked?: readonly string[];
  test?: SafetyTest;
  today: Date;
  /** One rower with a day already recorded: the dialog offers to clear it. */
  canClear?: boolean;
  client?: SupabaseClient;
  onRecorded: () => void;
  onClose: () => void;
}

export function RecordTestDialog({ people, picked = [], test: firstTest = "swim", today, canClear = false, client, onRecorded, onClose }: RecordTestDialogProps) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [test, setTest] = useState<SafetyTest>(firstTest);
  const [on, setOn] = useState(dayText(today));
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(picked));
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const single = people.length === 1;

  useDialog(root, onClose, { busy });
  const changed = ticked.size !== picked.length || [...ticked].some((id) => !picked.includes(id));
  useUnsavedGuard(!single && changed && !done);

  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    return q === "" ? people : people.filter((p) => p.name.toLowerCase().includes(q) || (p.group ?? "").toLowerCase().includes(q));
  }, [people, find]);
  const maxDay = dayText(today);
  const problem = on === "" ? "Pick the day it was done." : on > maxDay ? "That day hasn’t happened yet." : ticked.size === 0 ? "Tick who did it." : null;

  const toggle = (id: string) => setTicked((t) => {
    const next = new Set(t);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const tickShown = () => setTicked((t) => new Set([...t, ...shown.map((p) => p.id)]));

  async function save(clear: boolean) {
    if (busy || (!clear && problem !== null)) return;
    setBusy(true);
    setError(null);
    try {
      const n = await recordSafetyTest(client ?? getSupabase(), [...ticked], test, clear ? null : on);
      flushSync(() => setDone(true));
      announce(clear ? `${TEST_NAMES[test]} cleared.` : `${TEST_NAMES[test]} recorded for ${n === 1 ? "1 rower" : `${n} rowers`}.`);
      onRecorded();
      onClose();
    } catch (e) {
      setError(message(e) || "Couldn’t save it.");
      setBusy(false);
    }
  }

  const title = single ? `Record a ${TEST_NAMES[test].toLowerCase()} · ${people[0].name}` : `Record a ${TEST_NAMES[test].toLowerCase()}`;
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog sf-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>{title}</h2>
          <button type="button" className="pe-text-button" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        <div className="sf-seg" role="radiogroup" aria-label="Which test" onKeyDown={radioKeys}>
          {(["swim", "capsize"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={test === t} tabIndex={radioTabIndex(test === t)} className="sf-seg-button" onClick={() => setTest(t)} disabled={busy}>
              {TEST_NAMES[t]}
            </button>
          ))}
        </div>
        <label className="sf-field">
          <span className="sf-field-label">Done on</span>
          <input type="date" className="sf-input num" value={on} max={maxDay} onChange={(e) => setOn(e.target.value)} disabled={busy} />
        </label>
        {!single && (
          <>
            <div className="sf-pick-head">
              <input type="search" className="sf-input" placeholder="Find a rower or squad" aria-label="Find a rower or squad" value={find} onChange={(e) => setFind(e.target.value)} />
              <button type="button" className="sf-link-button" onClick={tickShown} disabled={shown.length === 0}>Tick all shown</button>
              {ticked.size > 0 && <button type="button" className="sf-link-button" onClick={() => setTicked(new Set())}>Clear</button>}
            </div>
            <ul className="sf-pick-list" aria-label="Who did it">
              {shown.map((p) => (
                <li key={p.id}>
                  <label className="sf-pick">
                    <input type="checkbox" checked={ticked.has(p.id)} onChange={() => toggle(p.id)} />
                    <span>{p.name}</span>
                    {p.group && <span className="sf-faint">{p.group}</span>}
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="sf-faint">Nobody matches.</li>}
            </ul>
            <p className="sf-faint num" aria-live="polite">{ticked.size === 1 ? "1 rower ticked" : `${ticked.size} rowers ticked`}</p>
          </>
        )}
        <div className="pe-dialog-buttons">
          <button type="button" className="pe-dialog-button" onClick={() => void save(false)} disabled={busy || problem !== null}>{busy ? "Saving…" : "Save"}</button>
          {single && canClear && (
            <button type="button" className="pe-dialog-button pe-dialog-button-destructive" onClick={() => void save(true)} disabled={busy}>Clear the day</button>
          )}
          {problem !== null && !busy && <p className="cal-note" aria-live="polite">{problem}</p>}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
