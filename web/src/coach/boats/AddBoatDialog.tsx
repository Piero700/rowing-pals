// Port of AddBoatSheet.swift: add a boat to a water session. The saved boats, each checked against who's available
// ("All 4 available", "Lucy can’t make it: swap them after adding", "Joe is already in M1 four"), or New boat. A saved
// boat already in the session isn't offered again.
import { useId, useRef } from "react";
import { clickOrTap } from "../shared/display";
import { useDialog } from "../shared/useDialog";
import { useVersion } from "../version/VersionContext";
import { crewLine, savedBoatCheck } from "../rules/boatRules";
import { label } from "../rules/boatType";
import type { SavedBoatRecord, SessionBoat } from "./boatService";
import { addableSavedBoats, seatedIn } from "./waterSessionModel";

export interface AddBoatDialogProps {
  /** "Sat 17 Oct · 07:00–09:00". */
  whenText: string;
  savedBoats: readonly SavedBoatRecord[];
  boats: readonly SessionBoat[];
  names: ReadonlyMap<string, string>;
  /** Who said they can go; null with no practice or race to check against. */
  available: ReadonlySet<string> | null;
  cant: ReadonlySet<string>;
  busy: boolean;
  onAdd: (saved: SavedBoatRecord) => void;
  onNew: () => void;
  onCancel: () => void;
}

export function AddBoatDialog({ whenText, savedBoats, boats, names, available, cant, busy, onAdd, onNew, onCancel }: AddBoatDialogProps) {
  const isNew = useVersion().version === "new";
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  useDialog(root, onCancel, { busy });

  const addable = addableSavedBoats(savedBoats, boats);
  const inBoat = seatedIn(boats);
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog bt-add" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>Add a boat</h2>
          <button type="button" className="pe-text-button" onClick={onCancel}>Cancel</button>
        </div>
        <p className="num">
          {whenText} · {available === null ? "no practice or race at this time to check against" : "checked against who’s available"}
        </p>
        {savedBoats.length === 0 ? (
          <p>No saved boats yet. Make a new one, and turn on Keep in Saved boats to add it {clickOrTap(isNew, "in one click", "in a tap")} next time.</p>
        ) : addable.length === 0 ? (
          <p>Every saved boat is in this session already.</p>
        ) : null}
        <ul className="bt-add-list">
          {addable.map((boat) => {
            const check = savedBoatCheck(boat, names, available, cant, inBoat);
            return (
              <li key={boat.id}>
                <button type="button" className="bt-add-row" disabled={busy} onClick={() => onAdd(boat)} aria-label={`Add ${boat.name}`}>
                  <span className="bt-add-type num">{label(boat.boatType)}</span>
                  <span className="bt-add-text">
                    <span className="bt-add-name">{boat.name}</span>
                    <span className="bt-add-crew">{crewLine(boat.seats, names)}</span>
                    <span className={check.isProblem ? "bt-add-check bt-add-problem num" : "bt-add-check num"}>{check.text}</span>
                  </span>
                  <span className="bt-add-plus" aria-hidden="true">+</span>
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="pe-dialog-button" onClick={onNew} disabled={busy}>New boat</button>
      </div>
    </div>
  );
}
