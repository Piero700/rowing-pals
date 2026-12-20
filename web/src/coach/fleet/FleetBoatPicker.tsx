// Crewing's "Which boat" (decision 137): the club's boat the crew rows in. Boats of the crew's type come first; one out
// of action is listed but can't be picked, and a crew already in one is told to move. Hidden while the club has no fleet.
import { useId } from "react";
import type { BoatType } from "../rules/boatType";
import { boatChoices, outFlag } from "./fleetRules";
import type { FleetItem } from "./fleetService";
import "./fleet.css";

export function FleetBoatPicker({ items, type, value, onChange }: {
  /** The club's fleet; null before it has loaded or before the migration has run. */
  items: readonly FleetItem[] | null;
  type: BoatType;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const id = useId();
  const choices = items ? boatChoices(items, type) : [];
  if (choices.length === 0) return null;
  const flag = outFlag(value, items);
  return (
    <div className="pe-group">
      <label className="pe-heading" htmlFor={id}>Which boat</label>
      <select id={id} className="fl-select" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}>
        <option value="">Not chosen</option>
        {choices.map((c) => (
          // The one a crew is already in stays choosable, so the page can say so; any other out-of-action boat can't be picked.
          <option key={c.id} value={c.id} disabled={c.disabled && c.id !== value}>{c.text}</option>
        ))}
      </select>
      {flag ? (
        <p className="fl-flag-line" role="alert">{`${flag}. Pick another boat for this crew.`}</p>
      ) : (
        <p className="form-notice">Boats out of action can’t be picked.</p>
      )}
    </div>
  );
}
