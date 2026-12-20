// Add boat or oars, and editing one (decision 137): what it is, its name, type, make, crew weight and condition, Save
// and Delete. The database refuses anyone who isn't a coach or admin; its words are shown as they come.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { useDialog } from "../shared/useDialog";
import { CONDITION_LABELS, CONDITIONS } from "./fleetRules";
import { deleteFleetItem, saveFleetItem } from "./fleetService";
import type { FleetItem, FleetItemDraft, FleetKind } from "./fleetService";
import "./fleet.css";

const KINDS: { id: FleetKind; label: string }[] = [{ id: "boat", label: "Boat" }, { id: "oars", label: "Oars" }];
const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function draftOf(item: FleetItem | null): FleetItemDraft {
  return {
    kind: item?.kind ?? "boat",
    name: item?.name ?? "",
    boatType: item?.boatType ?? "",
    make: item?.make ?? "",
    crewWeight: item?.crewWeight ?? "",
    condition: item?.condition ?? "ok",
    conditionNote: item?.conditionNote ?? "",
  };
}

export function FleetItemDialog({ item, client, onSaved, onDeleted, onClose }: {
  /** Null to add one. */
  item: FleetItem | null;
  client?: SupabaseClient;
  onSaved: (id: string) => void;
  onDeleted?: () => void;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<FleetItemDraft>(() => draftOf(item));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  useDialog(root, onClose, { busy, active: !asking, initial: nameField });
  const set = <K extends keyof FleetItemDraft>(key: K, value: FleetItemDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const boat = draft.kind === "boat";

  async function save() {
    if (draft.name.trim() === "") {
      setError("Give it a name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await saveFleetItem(client ?? getSupabase(), item?.id ?? null, draft);
      onSaved(id);
    } catch (e) {
      setError(message(e, "Couldn’t save it."));
      setBusy(false);
    }
  }

  async function remove() {
    if (!item) return;
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await deleteFleetItem(client ?? getSupabase(), item.id);
      onDeleted?.();
    } catch (e) {
      setError(message(e, "Couldn’t delete it."));
      setBusy(false);
    }
  }

  const goingOut = draft.condition === "out" && item?.condition !== "out";
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>{item ? `Edit ${item.name}` : "Add boat or oars"}</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy || draft.name.trim() === ""} onClick={() => void save()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        <fieldset className="pe-fieldset" disabled={busy}>
          <div className="pe-segments" role="radiogroup" aria-label="Boat or oars">
            {KINDS.map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={draft.kind === k.id} className="pe-segment" onClick={() => set("kind", k.id)}>{k.label}</button>
            ))}
          </div>
          <div className="cm-card">
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-name`}>Name</label>
              <span className="grouped-row-value">
                <input ref={nameField} id={`${heading}-name`} className="grouped-input" maxLength={60} autoComplete="off"
                  placeholder={boat ? "For example, Wensum" : "For example, Sweep oars · blue"} value={draft.name} onChange={(e) => set("name", e.target.value)} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-type`}>Type</label>
              <span className="grouped-row-value">
                <input id={`${heading}-type`} className="grouped-input num" maxLength={30} autoComplete="off"
                  placeholder={boat ? "8+, 4x, 1x" : "8 + 1 spare"} value={draft.boatType} onChange={(e) => set("boatType", e.target.value)} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-make`}>Make</label>
              <span className="grouped-row-value">
                <input id={`${heading}-make`} className="grouped-input" maxLength={40} autoComplete="off" placeholder="For example, Hughes"
                  value={draft.make} onChange={(e) => set("make", e.target.value)} />
              </span>
            </div>
            {boat && (
              <div className="grouped-row">
                <label className="grouped-row-label" htmlFor={`${heading}-weight`}>Crew weight</label>
                <span className="grouped-row-value">
                  <input id={`${heading}-weight`} className="grouped-input num" maxLength={30} autoComplete="off" placeholder="75–85 kg"
                    value={draft.crewWeight} onChange={(e) => set("crewWeight", e.target.value)} />
                </span>
              </div>
            )}
          </div>
          <h3 className="pe-heading">Condition</h3>
          <div className="pe-segments" role="radiogroup" aria-label="Condition">
            {CONDITIONS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={draft.condition === c} className="pe-segment" onClick={() => set("condition", c)}>{CONDITION_LABELS[c]}</button>
            ))}
          </div>
          {draft.condition !== "ok" && (
            <div className="cm-card">
              <div className="grouped-row">
                <label className="grouped-row-label" htmlFor={`${heading}-note`}>What’s wrong</label>
                <span className="grouped-row-value">
                  <input id={`${heading}-note`} className="grouped-input" maxLength={200} autoComplete="off" placeholder="For example, 1 blade cracked"
                    value={draft.conditionNote} onChange={(e) => set("conditionNote", e.target.value)} />
                </span>
              </div>
            </div>
          )}
          {goingOut && <p className="cl-note">Out of action: nobody can be crewed in it, and the coaches of outings it’s in are told.</p>}
          {error && <p className="cal-error" role="alert">{error}</p>}
          {item && (
            <button type="button" className="pe-dialog-button pe-dialog-button-destructive cm-remove" onClick={() => setAsking(true)}>
              {boat ? "Delete boat" : "Delete oars"}
            </button>
          )}
        </fieldset>
      </div>
      {asking && item && (
        <SeriesChoice
          title={`Delete ${item.name}?`}
          message="It comes off the fleet, with its damage reports. Crews in it keep their seats."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)}
        />
      )}
    </div>
  );
}
