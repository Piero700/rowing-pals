// Add a role, or edit one (decision 137): its title, who holds it, whether rowers see it, and its duty. The safety
// officer can read safety details and record tests; the welfare officer is who rowers are told to talk to.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { useDialog } from "../shared/useDialog";
import type { ClubPerson } from "./clubService";
import { deleteCommitteeRole, saveCommitteeRole, DUTY_LABELS } from "./committeeService";
import type { CommitteeDraft, CommitteeDuty, CommitteeRole } from "./committeeService";
import "../fleet/fleet.css";
import { radioKeys, radioTabIndex } from "../shared/radioKeys";

const DUTIES: { id: CommitteeDuty | null; label: string }[] = [
  { id: null, label: "None" }, { id: "welfare", label: DUTY_LABELS.welfare }, { id: "safety", label: DUTY_LABELS.safety },
];

const DUTY_NOTES: Record<CommitteeDuty, string> = {
  welfare: "Rowers are shown who the welfare officer is, so they know who to talk to.",
  safety: "The safety officer can read rowers’ safety details and medical notes, record swim tests and capsize drills, and set the water flag.",
};

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function CommitteeRoleDialog({ role, people, client, onSaved, onClose }: {
  /** Null to add one. */
  role: CommitteeRole | null;
  /** The club's members, alphabetical. */
  people: readonly ClubPerson[];
  client?: SupabaseClient;
  onSaved: () => void;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<CommitteeDraft>({
    title: role?.title ?? "", userId: role?.userId ?? null, shownToRowers: role?.shownToRowers ?? false, duty: role?.duty ?? null,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  useDialog(root, onClose, { busy, active: !asking, initial: titleField });
  const set = <K extends keyof CommitteeDraft>(key: K, value: CommitteeDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  async function run(work: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      onSaved();
    } catch (e) {
      setError(message(e, fallback));
      setBusy(false);
    }
  }

  // A duty is for someone rowers can find: choosing one shows the role to rowers, which can still be turned off.
  const chooseDuty = (duty: CommitteeDuty | null) => setDraft((d) => ({ ...d, duty, shownToRowers: duty !== null && d.duty === null ? true : d.shownToRowers }));
  const gone = draft.userId !== null && !people.some((p) => p.id === draft.userId);

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>{role ? "Edit role" : "Add a role"}</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy || draft.title.trim() === ""}
            onClick={() => void run(() => saveCommitteeRole(client ?? getSupabase(), role?.id ?? null, draft), "Couldn’t save the role.")}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        <fieldset className="pe-fieldset" disabled={busy}>
          <div className="cm-card">
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-title`}>Role</label>
              <span className="grouped-row-value">
                <input ref={titleField} id={`${heading}-title`} className="grouped-input" maxLength={60} autoComplete="off" placeholder="For example, Treasurer"
                  value={draft.title} onChange={(e) => set("title", e.target.value)} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-person`}>Person</label>
              <span className="grouped-row-value">
                <select id={`${heading}-person`} className="fl-select" value={draft.userId ?? ""} onChange={(e) => set("userId", e.target.value === "" ? null : e.target.value)}>
                  <option value="">Nobody yet</option>
                  {gone && <option value={draft.userId!}>Not in the club now</option>}
                  {people.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
                </select>
              </span>
            </div>
            <label className="grouped-row cm-toggle">
              <span className="grouped-row-label">Shown to rowers</span>
              <span className="grouped-row-value">
                <input type="checkbox" checked={draft.shownToRowers} onChange={(e) => set("shownToRowers", e.target.checked)} />
              </span>
            </label>
          </div>
          <h3 className="pe-heading">Duty</h3>
          <div className="pe-segments" role="radiogroup" aria-label="Duty" onKeyDown={radioKeys}>
            {DUTIES.map((d) => (
              <button key={d.label} type="button" role="radio" aria-checked={draft.duty === d.id} tabIndex={radioTabIndex(draft.duty === d.id)} className="pe-segment" onClick={() => chooseDuty(d.id)}>{d.label}</button>
            ))}
          </div>
          <p className="cl-note">{draft.duty ? DUTY_NOTES[draft.duty] : "Roles shown to rowers are on their club card, so they know who to talk to."}</p>
          {error && <p className="cal-error" role="alert">{error}</p>}
          {role && (
            <button type="button" className="pe-dialog-button pe-dialog-button-destructive cm-remove" onClick={() => setAsking(true)}>Remove role</button>
          )}
        </fieldset>
      </div>
      {asking && role && (
        <SeriesChoice
          title={`Remove ${role.title}?`}
          message={role.duty === "safety" ? "Its holder stops seeing safety details unless they coach." : "It comes off the committee. The person stays in the club."}
          choices={[{ label: "Remove", destructive: true, onChoose: () => { setAsking(false); void run(() => deleteCommitteeRole(client ?? getSupabase(), role.id), "Couldn’t remove the role."); } }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)}
        />
      )}
    </div>
  );
}
