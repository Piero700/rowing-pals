import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { maxLength, problem, takenMessage, tidied } from "../rules/clubNameRules";
import { useDialog } from "../shared/useDialog";
import { clubFocusChoices, clubNameIsFree, joinPolicyChoices, policyNote, updateClub, type ClubDetails, type JoinPolicy } from "./clubService";

/** Edit club (ClubFormView in edit mode, decision 25): name, location, Who can join, Club focus and description, for the
 * owner and co-owners. The name is checked as typed (decision 98) and again by the database on Save. */
export function ClubEditDialog({ club, client, onSaved, onClose }: { club: ClubDetails; client?: SupabaseClient; onSaved: () => Promise<void>; onClose: () => void }) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(club.name);
  const [location, setLocation] = useState(club.location ?? "");
  const [policy, setPolicy] = useState<JoinPolicy>(club.policy);
  const [focus, setFocus] = useState(club.focus);
  const [description, setDescription] = useState(club.description ?? "");
  const [taken, setTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy, initial: nameField });

  // Asks the database whether the name is free once typing pauses; the club's own name is never "taken".
  useEffect(() => {
    setTaken(false);
    if (problem(name) !== null) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const free = await clubNameIsFree(client ?? getSupabase(), tidied(name), club.id);
        if (!cancelled) setTaken(!free);
      } catch {
        /* the check is a courtesy: Save still answers */
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [name, club.id, client]);

  const canSave = problem(name) === null && !taken && !busy;

  async function save() {
    if (!canSave) return;
    setBusy(true);
    setError(null);
    try {
      await updateClub(client ?? getSupabase(), { name, description, location, policy, focus });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t save the club.");
      setBusy(false);
      return;
    }
    try {
      await onSaved();
    } finally {
      onClose();
    }
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>Edit club</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={!canSave} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
        </div>
        <fieldset className="pe-fieldset" disabled={busy}>
          <div className="cm-card">
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-name`}>Club name</label>
              <span className="grouped-row-value">
                <input ref={nameField} id={`${heading}-name`} className="grouped-input" type="text" maxLength={maxLength} placeholder="Your club name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-location`}>Location</label>
              <span className="grouped-row-value">
                <input id={`${heading}-location`} className="grouped-input" type="text" maxLength={80} placeholder="City or online" autoComplete="off" value={location} onChange={(e) => setLocation(e.target.value)} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-policy`}>Who can join</label>
              <span className="grouped-row-value">
                <select id={`${heading}-policy`} className="grouped-input" value={policy} onChange={(e) => setPolicy(e.target.value as JoinPolicy)}>
                  {joinPolicyChoices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-focus`}>Club focus</label>
              <span className="grouped-row-value">
                <select id={`${heading}-focus`} className="grouped-input" value={focus} onChange={(e) => setFocus(e.target.value)}>
                  {clubFocusChoices.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </span>
            </div>
            <div className="grouped-row">
              <textarea className="grouped-field" aria-label="Description" rows={3} maxLength={400} placeholder="Description: what brings your crew together?" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
          <p className="form-notice">{policyNote(policy)}</p>
          {taken && <p className="cal-error" role="alert">{takenMessage(name)}</p>}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </fieldset>
      </div>
    </div>
  );
}
