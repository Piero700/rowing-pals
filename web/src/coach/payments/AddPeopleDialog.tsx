import { useId, useRef, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { useDialog } from "../shared/useDialog";
import type { PayPerson } from "./feeTypes";

/** Adds club members to a fee by name: a coach who doesn't row, or someone outside its squads. */
export function AddPeopleDialog({ feeTitle, people, kitOrder, onAdd, onClose }: {
  feeTitle: string;
  /** Members not on the fee yet, by name. */
  people: PayPerson[];
  /** A kit order: they can order, rather than owing now. */
  kitOrder: boolean;
  onAdd: (ids: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useId();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  async function add() {
    setBusy(true);
    setError(null);
    try {
      await onAdd(picked);
      onClose();
    } catch (e) {
      setError(`Couldn’t add them. ${e instanceof Error ? e.message : ""}`.trim());
      setBusy(false);
    }
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>Add people · {feeTitle}</h2>
          <button type="button" className="pe-text-button" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        <p>{kitOrder ? "They can order from it on their phone." : "They owe it from now, and see it on their phone."}</p>
        {people.length === 0 ? (
          <p className="form-notice">Everyone in the club is on it already.</p>
        ) : (
          <GroupedCard>
            <div className="pay-pick-list">
              {people.map((p) => (
                <label key={p.id} className="pay-pick">
                  <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} />
                  <span>{p.name}</span>
                  {!p.isRower && <span className="pay-faint">Doesn’t row</span>}
                </label>
              ))}
            </div>
          </GroupedCard>
        )}
        <div className="pe-dialog-buttons">
          <button type="button" className="pe-dialog-button" onClick={() => void add()} disabled={picked.length === 0 || busy}>
            {busy ? "Adding…" : picked.length > 1 ? `Add ${picked.length} people` : "Add"}
          </button>
          {error && <p className="cal-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
