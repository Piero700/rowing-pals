import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { getSupabase } from "../../../lib/supabase";
import { RowerAvatar } from "../../rowers/RowerAvatar";
import { useDialog } from "../../shared/useDialog";
import type { Named } from "../../shared/useCoachingTeam";
import { setSquadCoaches } from "../coachingTeamService";

/** Which coaches look after a squad (decision 125): the club's coaches as checkboxes, saved through `set_squad_coaches`
 * (owners and co-owners only). `kept` are coach ids stored for the squad who aren't coaches now: the database holds those
 * rows on purpose, so a save sends them along. The choice stays on screen when the database refuses the save. */
export function SquadCoachesDialog({
  squadId, squadName, coaches, chosen, kept, client, onSaved, onClose,
}: {
  squadId: string;
  squadName: string;
  coaches: readonly Named[];
  chosen: readonly string[];
  kept: readonly string[];
  client?: SupabaseClient;
  /** Runs after a save, before the dialog closes: the page reads again. */
  onSaved: () => void;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(chosen));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setSquadCoaches(client ?? getSupabase(), squadId, [...picked, ...kept.filter((id) => !picked.has(id))]);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t save the coaches.");
      setBusy(false);
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>{`Coaches of ${squadName}`}</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        <fieldset className="pe-fieldset" disabled={busy}>
          {coaches.length === 0 ? (
            <p className="cm-empty">Nobody in the club is a coach yet. Make someone a coach under Members and roles.</p>
          ) : (
            <ul className="cm-list">
              {coaches.map((c) => (
                <li key={c.id}>
                  <label className="cm-row cm-pick">
                    <RowerAvatar name={c.name} />
                    <span className="cm-who"><span className="cm-name">{c.name}</span></span>
                    <input type="checkbox" aria-label={c.name} checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                  </label>
                </li>
              ))}
            </ul>
          )}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </fieldset>
      </div>
    </div>
  );
}
