import { useState } from "react";
import { DurationField } from "../../components/DurationField";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { Segments, Stepper } from "../calendar/PlanItemForms";
import type { WorkoutPiece } from "../rules/calendarTypes";
import {
  REPS_RANGE, pieceFields, pieceFrom, pieceProblem, rateInvalid, ratesOutOfOrder, valueProblem,
} from "./pieceModel";

/** Adding or changing one piece of a land session (PieceEditorSheet): what the piece is, then its optional targets. Every
 * time is typed in DurationField, digits only with the colon put in as you type. Split left empty is Auto: each rower's
 * own target from the Pace Engine, for the zone and distance. */
export function PieceEditor({
  original, onSave, onCancel, onRemove,
}: { original: WorkoutPiece | null; onSave: (piece: WorkoutPiece) => void; onCancel: () => void; onRemove: (() => void) | null }) {
  const [f, setF] = useState(() => pieceFields(original));
  const piece = pieceFrom(f);
  const valueIssue = valueProblem(f);
  const problem = pieceProblem(f);
  return (
    <section className="pe-group wk-piece" aria-label={original ? "Edit piece" : "Add piece"}>
      <div className="pe-item-head">
        <button type="button" className="pe-text-button" onClick={onCancel}>Cancel</button>
        <h2>{original ? "Edit piece" : "Add piece"}</h2>
        <button type="button" className="pe-text-button pe-text-button-bold" disabled={piece === null}
          onClick={() => piece && onSave(piece)}>Done</button>
      </div>
      <Segments label="Measured by" value={f.kind} options={[{ value: "distance", label: "Distance" }, { value: "time", label: "Time" }]}
        onChange={(kind) => setF({ ...f, kind, distanceText: "", timeMs: null })} />
      <GroupedCard>
        <GroupedRow label={f.kind === "distance" ? "Distance" : "Time"}>
          {f.kind === "distance" ? (
            <>
              <input className={`grouped-input num${valueIssue ? " pe-invalid" : ""}`} inputMode="numeric" aria-label="Distance"
                aria-invalid={valueIssue !== null} placeholder="2000" value={f.distanceText}
                onChange={(e) => setF({ ...f, distanceText: e.target.value })} />
              <span className="pe-unit">m</span>
            </>
          ) : (
            <DurationField label="Time" placeholder="20:00" valueMs={f.timeMs} onChange={(timeMs) => setF({ ...f, timeMs })} />
          )}
        </GroupedRow>
        <Stepper label="Reps" noun="reps" value={f.reps} {...REPS_RANGE} onChange={(reps) => setF({ ...f, reps })} />
      </GroupedCard>

      <h3 className="pe-heading">Targets · optional</h3>
      <GroupedCard>
        <GroupedRow label="Rest">
          <DurationField label="Rest" placeholder="None" valueMs={f.restMs} onChange={(restMs) => setF({ ...f, restMs })} />
        </GroupedRow>
        <GroupedRow label="Rate">
          <input className={`grouped-input num wk-rate${rateInvalid(f.rateMinText) ? " pe-invalid" : ""}`} inputMode="numeric"
            aria-label="Rate from" placeholder="From" value={f.rateMinText}
            onChange={(e) => setF({ ...f, rateMinText: e.target.value })} />
          <span className="pe-unit">–</span>
          <input className={`grouped-input num wk-rate${rateInvalid(f.rateMaxText) || ratesOutOfOrder(f) ? " pe-invalid" : ""}`}
            inputMode="numeric" aria-label="Rate to" placeholder="To" value={f.rateMaxText}
            onChange={(e) => setF({ ...f, rateMaxText: e.target.value })} />
        </GroupedRow>
        <GroupedRow label="Split">
          <DurationField label="Split" placeholder="Auto" valueMs={f.splitMs}
            onChange={(splitMs) => setF({ ...f, splitMs })} />
          <span className="pe-unit">/500m</span>
        </GroupedRow>
      </GroupedCard>
      <p className="form-notice">Split on Auto: each rower gets their own target, predicted from their erg posts, for this zone and distance.</p>
      {problem && <p className="form-error" role="alert">{problem}</p>}
      {onRemove && (
        <>
          <div className="form-gap" />
          <GroupedCard>
            <button type="button" className="grouped-button form-link-destructive" onClick={onRemove}>
              <div className="grouped-row pe-centred"><span className="grouped-row-label">Remove piece</span></div>
            </button>
          </GroupedCard>
        </>
      )}
    </section>
  );
}
