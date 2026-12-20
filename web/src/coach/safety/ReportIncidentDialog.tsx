// Report an incident (decision 137): from a session page or Club › Safety, by coaches, admins and the safety officer. Read
// only by the safety officer, admins and whoever wrote it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getSupabase } from "../../lib/supabase";
import { dayText, time } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { useDialog } from "../shared/useDialog";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { message, reportIncident } from "./safetyService";
import "./safety.css";

export const INCIDENT_LIMIT = 4000;

/** "2026-12-17T06:30" for a datetime-local field. */
export const localStamp = (d: Date): string => `${dayText(d)}T${time(d)}`;

export interface ReportIncidentDialogProps {
  /** The session it happened at; null from Club › Safety. */
  practiceId: string | null;
  /** What the dialog says it's about: "UT2 paddle, Sat 19 Dec". */
  about?: string;
  /** When it opens: the session's start if it has started, else now. */
  when: Date;
  now: Date;
  client?: SupabaseClient;
  onReported: () => void;
  onClose: () => void;
}

export function ReportIncidentDialog({ practiceId, about, when, now, client, onReported, onClose }: ReportIncidentDialogProps) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(localStamp(when <= now ? when : now));
  const [what, setWhat] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });
  useUnsavedGuard(what.trim() !== "" && !done);

  const happened = at ? new Date(at) : null;
  const problem = !happened || Number.isNaN(happened.getTime()) ? "Say when it happened."
    : happened.getTime() > now.getTime() + 60 * 60 * 1000 ? "That time hasn’t happened yet."
      : what.trim() === "" ? "Say what happened." : null;

  async function send() {
    if (busy || problem !== null || !happened) return;
    setBusy(true);
    setError(null);
    try {
      await reportIncident(client ?? getSupabase(), practiceId, happened, what);
      flushSync(() => setDone(true));
      announce("Incident reported.");
      onReported();
      onClose();
    } catch (e) {
      setError(message(e) || "Couldn’t report it.");
      setBusy(false);
    }
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog sf-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>Report an incident</h2>
          <button type="button" className="pe-text-button" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        {about && <p className="sf-faint num">{about}</p>}
        <label className="sf-field">
          <span className="sf-field-label">When</span>
          <input type="datetime-local" className="sf-input num" value={at} max={localStamp(now)} onChange={(e) => setAt(e.target.value)} disabled={busy} />
        </label>
        <label className="sf-field sf-field-block">
          <span className="sf-field-label">What happened</span>
          <textarea className="sf-input sf-textarea" rows={6} maxLength={INCIDENT_LIMIT} value={what} disabled={busy}
            placeholder="Who was involved, what happened, what was done, and anyone who needs to follow it up." onChange={(e) => setWhat(e.target.value)} />
        </label>
        <p className="sf-faint sf-small">Only the safety officer, the club’s admins and you can read it.</p>
        <div className="pe-dialog-buttons">
          <button type="button" className="pe-dialog-button" onClick={() => void send()} disabled={busy || problem !== null}>{busy ? "Sending…" : "Report"}</button>
          {problem !== null && what !== "" && <p className="cal-note" aria-live="polite">{problem}</p>}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
