import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { RowerAvatar } from "../rowers/RowerAvatar";
import { capitalised } from "../rules/capitalised";
import { useDialog } from "../shared/useDialog";
import { createSquad, deleteSquad, renameSquad, setSquadMembers, type ClubPerson, type ClubSquad } from "./clubService";

const sameMembers = (a: ReadonlySet<string>, b: readonly string[]) => a.size === b.length && b.every((id) => a.has(id));

/** One squad, or a new one (SquadEditView, decision 39): its name, its members chosen from the club's rowers with Select
 * all, Save and Delete squad. `squad` is null for a new one. The edits stay on screen when the database refuses a save. */
export function SquadEditDialog({
  squad, rowers, client, onSaved, onClose,
}: {
  squad: ClubSquad | null;
  /** The club's rowing members, alphabetical: who can be put in a squad. */
  rowers: readonly ClubPerson[];
  client?: SupabaseClient;
  /** Runs after a save or a delete, before the dialog closes: the page reads the squads again. */
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(squad?.name ?? "");
  const [memberIds, setMemberIds] = useState<ReadonlySet<string>>(new Set(squad?.memberIds ?? []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // A new squad made by a Save whose member step then failed: a second Save must not make it again.
  const createdId = useRef<string | null>(null);
  const createdName = useRef<string | null>(null);
  // Closing after a Save that made the squad but not its members: the page reads the squads again so the list shows it.
  const close = () => {
    if (createdId.current) void onSaved();
    onClose();
  };
  useDialog(root, close, { busy, active: !confirmingDelete, initial: nameField });

  const allSelected = rowers.length > 0 && rowers.every((r) => memberIds.has(r.id));
  const toggle = (id: string) =>
    setMemberIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function save() {
    const trimmed = name.trim();
    if (trimmed === "") {
      setError("Give the squad a name.");
      return;
    }
    setBusy(true);
    setError(null);
    const sb = client ?? getSupabase();
    try {
      const id = squad?.id ?? createdId.current;
      if (id && squad) {
        if (squad.name !== trimmed) await renameSquad(sb, id, trimmed);
        if (!sameMembers(memberIds, squad.memberIds)) await setSquadMembers(sb, id, [...memberIds]);
      } else if (id) {
        // The squad was made by an earlier Save: a name edited since is sent too.
        if (createdName.current !== trimmed) {
          await renameSquad(sb, id, trimmed);
          createdName.current = trimmed;
        }
        await setSquadMembers(sb, id, [...memberIds]);
      } else {
        createdId.current = await createSquad(sb, trimmed);
        createdName.current = trimmed;
        await setSquadMembers(sb, createdId.current, [...memberIds]);
      }
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t save the squad.");
      setBusy(false);
      return;
    }
    try {
      await onSaved();
    } finally {
      onClose();
    }
  }

  async function remove() {
    if (!squad) return;
    setConfirmingDelete(false);
    setBusy(true);
    setError(null);
    try {
      await deleteSquad(client ?? getSupabase(), squad.id);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t delete the squad.");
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
          <button type="button" className="pe-text-button" disabled={busy} onClick={close}>Cancel</button>
          <h2 id={heading}>{squad ? "Edit squad" : "New squad"}</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy || name.trim() === ""} onClick={() => void save()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        <fieldset className="pe-fieldset" disabled={busy}>
          <div className="cm-card">
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-name`}>Name</label>
              <span className="grouped-row-value">
                <input ref={nameField} id={`${heading}-name`} className="grouped-input" type="text" placeholder="Squad name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
              </span>
            </div>
          </div>
          <div className="pe-item-head cm-members-head">
            <h3 className="pe-heading num">{`Members · ${memberIds.size} selected`}</h3>
            <button type="button" className="cal-text-button" disabled={rowers.length === 0} onClick={() => setMemberIds(allSelected ? new Set() : new Set(rowers.map((r) => r.id)))}>
              {allSelected ? "Select none" : "Select all"}
            </button>
          </div>
          {rowers.length === 0 ? (
            <p className="cm-empty">Nobody who rows is in the club yet.</p>
          ) : (
            <ul className="cm-list">
              {rowers.map((r) => (
                <li key={r.id}>
                  <label className="cm-row cm-pick">
                    <RowerAvatar name={r.displayName} />
                    <span className="cm-who">
                      <span className="cm-name">{r.displayName}</span>
                      <span className="cm-detail">{capitalised(r.category)}</span>
                    </span>
                    <input type="checkbox" aria-label={r.displayName} checked={memberIds.has(r.id)} onChange={() => toggle(r.id)} />
                  </label>
                </li>
              ))}
            </ul>
          )}
          {error && <p className="cal-error" role="alert">{error}</p>}
          {squad && (
            <button type="button" className="pe-dialog-button pe-dialog-button-destructive cm-remove" onClick={() => setConfirmingDelete(true)}>Delete squad</button>
          )}
        </fieldset>
      </div>
      {confirmingDelete && (
        <SeriesChoice
          title={`Delete ${name.trim() === "" ? "this squad" : name}?`}
          message="Its rowers stay in the club and in any other squads."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel"
          onDismiss={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  );
}
