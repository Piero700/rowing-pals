// The water flag (decision 137): green, amber or red with a short note, set by coaches, admins and the safety officer in
// Club › Safety, and shown in This week's header and on outings. Both hide while the migration hasn't run.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { dayLabel, time } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { FLAG_NAMES, WATER_FLAGS, type WaterFlag } from "./safetyRules";
import { loadWaterFlag, message, setWaterFlag, WATER_FLAG_EVENT, waterFlagChanged, type WaterFlagState } from "./safetyService";
import "./safety.css";
import { radioKeys, radioTabIndex } from "../shared/radioKeys";

/** The club's water flag, read again whenever it is set anywhere on the page. Null while loading or when it isn't there. */
export function useWaterFlag(clubId: string, client?: SupabaseClient): { state: WaterFlagState | null; missing: boolean; error: string | null; reload: () => void } {
  const [state, setState] = useState<WaterFlagState | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    const again = () => setTries((n) => n + 1);
    window.addEventListener(WATER_FLAG_EVENT, again);
    return () => window.removeEventListener(WATER_FLAG_EVENT, again);
  }, []);
  useEffect(() => {
    let current = true;
    loadWaterFlag(client ?? getSupabase(), clubId).then(
      (s) => {
        if (!current) return;
        setMissing(s === null);
        setState(s);
        setError(null);
      },
      (e) => current && setError(message(e)),
    );
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);
  return { state, missing, error, reload: () => setTries((n) => n + 1) };
}

/** "Water: Amber · crews of 8 and 4 only". */
export const flagText = (flag: WaterFlag, note: string | null): string => `Water: ${FLAG_NAMES[flag]}${note ? ` · ${note}` : ""}`;

/** The flag as a small badge, for This week's header, an outing's page and Club › Safety. Nothing when no flag is up. */
export function WaterFlagBadge({ clubId, client, short = false }: { clubId: string; client?: SupabaseClient; short?: boolean }) {
  const { state } = useWaterFlag(clubId, client);
  if (!state?.flag) return null;
  return <FlagChip flag={state.flag} note={short ? null : state.note} />;
}

export function FlagChip({ flag, note }: { flag: WaterFlag; note: string | null }) {
  return (
    <span className={`sf-flag sf-flag-${flag}`} role="status">
      <i className="sf-flag-dot" aria-hidden="true" />
      {flagText(flag, note)}
    </span>
  );
}

/** Setting it: Green, Amber, Red or None, and a short note. Only for those who may (`canManage`); others see the badge. */
export function WaterFlagControl({ clubId, client, canManage }: { clubId: string; client?: SupabaseClient; canManage: boolean }) {
  const id = useId();
  const { state, missing, error: loadError, reload } = useWaterFlag(clubId, client);
  const [flag, setFlag] = useState<WaterFlag | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setFlag(state.flag);
    setNote(state.note ?? "");
  }, [state]);

  if (missing) return null;
  if (loadError) {
    return (
      <div className="cal-error-row">
        <p className="cal-error" role="alert">{`Couldn’t load the water flag. ${loadError}`.trim()}</p>
        <button type="button" className="cal-text-button" onClick={reload}>Try again</button>
      </div>
    );
  }
  if (!state) return <p className="cal-note" aria-busy="true">Loading…</p>;
  if (!canManage) return state.flag ? <FlagChip flag={state.flag} note={state.note} /> : <p className="sf-faint">No water flag up.</p>;

  const changed = flag !== state.flag || (flag !== null && note.trim() !== (state.note ?? ""));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await setWaterFlag(client ?? getSupabase(), flag, note);
      announce(flag === null ? "Water flag taken down." : `${flagText(flag, note.trim() || null)}.`);
      waterFlagChanged();
    } catch (e) {
      setError(message(e) || "Couldn’t set the water flag.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sf-flag-control">
      <div className="sf-seg" role="radiogroup" aria-label="Water flag" onKeyDown={radioKeys}>
        {WATER_FLAGS.map((f) => (
          <button key={f} type="button" role="radio" aria-checked={flag === f} tabIndex={radioTabIndex(flag === f)} className={`sf-seg-button sf-seg-${f}`} disabled={busy} onClick={() => setFlag(f)}>
            <i className={`sf-flag-dot sf-flag-${f}`} aria-hidden="true" />{FLAG_NAMES[f]}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={flag === null} tabIndex={radioTabIndex(flag === null)} className="sf-seg-button" disabled={busy} onClick={() => setFlag(null)}>None</button>
      </div>
      {flag !== null && (
        <label className="sf-field" htmlFor={`${id}-note`}>
          <span className="sf-field-label">Note</span>
          <input id={`${id}-note`} className="sf-input" maxLength={120} placeholder="crews of 8 and 4 only" value={note} disabled={busy} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}
      <div className="sf-actions">
        <button type="button" className="cal-head-button" disabled={!changed || busy} onClick={() => void save()}>{busy ? "Saving…" : "Set the flag"}</button>
        {state.setAt && <span className="sf-faint sf-small num">{`Set ${dayLabel(state.setAt)} ${time(state.setAt)}`}</span>}
      </div>
      <p className="sf-faint sf-small">Rowers see it on their week, and coaches on This week and every outing.</p>
      {error && <p className="cal-error" role="alert">{error}</p>}
    </div>
  );
}
