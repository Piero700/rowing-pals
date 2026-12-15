import { useState } from "react";
import { DurationField } from "../../components/DurationField";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import type { ExerciseLoad, PlanErgPiece, PlanExercise } from "../rules/calendarTypes";
import {
  EXERCISE_RANGES, ergFields, ergFrom, ergValueProblem, exerciseFields, exerciseFrom, exerciseNames,
  loadProblem, rateProblem,
} from "./practiceEditorModel";

/** A count with − and + (the iPhone's Stepper). `noun` names it for screen readers: "Fewer rounds", "More rounds". */
export function Stepper({
  label, noun, value, min, max, step = 1, onChange,
}: { label: string; noun: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  return (
    <GroupedRow label={label}>
      <span className="pe-stepper" role="group" aria-label={label}>
        <span className="pe-stepper-value num">{value}</span>
        <button type="button" className="pe-icon-button" aria-label={`Fewer ${noun}`} title={`Fewer ${noun}`} disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - step))}>−</button>
        <button type="button" className="pe-icon-button" aria-label={`More ${noun}`} title={`More ${noun}`} disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + step))}>+</button>
      </span>
    </GroupedRow>
  );
}

/** A row of choices where one is on (the iPhone's PillSegmentedControl). */
export function Segments<T extends string>({
  label, options, value, onChange, disabled = [],
}: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; disabled?: readonly T[] }) {
  return (
    <div className="pe-segments" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="pe-segment" disabled={disabled.includes(o.value)}
          onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

function ItemHead({ title, canSave, onDone, onCancel }: { title: string; canSave: boolean; onDone: () => void; onCancel: () => void }) {
  return (
    <div className="pe-item-head">
      <button type="button" className="pe-text-button" onClick={onCancel}>Cancel</button>
      <h2>{title}</h2>
      <button type="button" className="pe-text-button pe-text-button-bold" disabled={!canSave} onClick={onDone}>Done</button>
    </div>
  );
}

const LOADS: { value: ExerciseLoad["kind"] | "none"; label: string }[] = [
  { value: "kg", label: "kg" }, { value: "percent", label: "% of max" }, { value: "bodyweight", label: "Bodyweight" }, { value: "none", label: "None" },
];

/** Adding or changing one exercise (PlanExerciseEditor): its name (or a quick pick), sets, reps or seconds, the load and a note. */
export function ExerciseForm({
  original, onSave, onCancel, onRemove,
}: { original: PlanExercise | null; onSave: (e: PlanExercise) => void; onCancel: () => void; onRemove: (() => void) | null }) {
  const [f, setF] = useState(() => exerciseFields(original));
  const problem = loadProblem(f);
  const exercise = exerciseFrom(f);
  const seconds = f.unit === "seconds";
  return (
    <section className="pe-group">
      <ItemHead title={original ? "Edit exercise" : "Add exercise"} canSave={exercise !== null} onCancel={onCancel}
        onDone={() => exercise && onSave(exercise)} />
      <GroupedCard>
        <GroupedRow label="Name">
          <input className="grouped-input" aria-label="Name" placeholder="Back squat" value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })} />
        </GroupedRow>
        <div className="pe-chips">
          {exerciseNames.map((n) => (
            <button key={n} type="button" className="pe-chip" aria-pressed={f.name === n} onClick={() => setF({ ...f, name: n })}>{n}</button>
          ))}
        </div>
      </GroupedCard>
      <div className="form-gap" />
      <GroupedCard>
        <Stepper label="Sets" noun="sets" value={f.sets} {...EXERCISE_RANGES.sets} onChange={(sets) => setF({ ...f, sets })} />
        <Segments label="Measured in" value={f.unit} options={[{ value: "reps", label: "Reps" }, { value: "seconds", label: "Seconds" }]}
          onChange={(unit) => setF({ ...f, unit })} />
        <Stepper label={seconds ? "Seconds" : "Reps"} noun={seconds ? "seconds" : "reps"} value={f.reps} {...EXERCISE_RANGES.reps}
          step={seconds ? 5 : 1} onChange={(reps) => setF({ ...f, reps })} />
      </GroupedCard>
      <p className="pe-heading">Load</p>
      <GroupedCard>
        <Segments label="Load" value={f.loadKind ?? "none"} options={LOADS}
          onChange={(v) => setF({ ...f, loadKind: v === "none" ? null : v, loadText: "" })} />
        {(f.loadKind === "kg" || f.loadKind === "percent") && (
          <GroupedRow label={f.loadKind === "kg" ? "Weight" : "Percent of max"}>
            <input className={`grouped-input num${problem ? " pe-invalid" : ""}`} inputMode="decimal"
              aria-label={f.loadKind === "kg" ? "Weight" : "Percent of max"} placeholder={f.loadKind === "kg" ? "40" : "70"}
              value={f.loadText} onChange={(e) => setF({ ...f, loadText: e.target.value })} />
            <span className="pe-unit">{f.loadKind === "kg" ? "kg" : "%"}</span>
          </GroupedRow>
        )}
      </GroupedCard>
      <p className="pe-heading">Note · optional</p>
      <GroupedCard>
        <GroupedRow label="Note">
          <input className="grouped-input" aria-label="Note" placeholder="Slow on the way down" maxLength={120} value={f.note}
            onChange={(e) => setF({ ...f, note: e.target.value })} />
        </GroupedRow>
      </GroupedCard>
      {problem && <p className="form-error" role="alert">{problem}</p>}
      {onRemove && (
        <>
          <div className="form-gap" />
          <GroupedCard>
            <button type="button" className="grouped-button form-link-destructive" onClick={onRemove}>
              <div className="grouped-row pe-centred"><span className="grouped-row-label">Remove exercise</span></div>
            </button>
          </GroupedCard>
        </>
      )}
    </section>
  );
}

/** Adding or changing one erg piece of a mixed session (PlanErgPieceEditor): a time or a distance, an optional rate and a note. */
export function ErgForm({
  original, onSave, onCancel, onRemove,
}: { original: PlanErgPiece | null; onSave: (p: PlanErgPiece) => void; onCancel: () => void; onRemove: (() => void) | null }) {
  const [f, setF] = useState(() => ergFields(original));
  const piece = ergFrom(f);
  const valueProblem = ergValueProblem(f);
  const rateIssue = rateProblem(f);
  return (
    <section className="pe-group">
      <ItemHead title={original ? "Edit erg piece" : "Add erg piece"} canSave={piece !== null} onCancel={onCancel}
        onDone={() => piece && onSave(piece)} />
      <GroupedCard>
        <Segments label="Measured by" value={f.measure} options={[{ value: "time", label: "Time" }, { value: "distance", label: "Distance" }]}
          onChange={(measure) => setF({ ...f, measure, timeMs: null, distanceText: "" })} />
        <GroupedRow label={f.measure === "time" ? "Time" : "Distance"}>
          {f.measure === "time" ? (
            <DurationField label="Time" valueMs={f.timeMs} onChange={(timeMs) => setF({ ...f, timeMs })} />
          ) : (
            <>
              <input className={`grouped-input num${valueProblem ? " pe-invalid" : ""}`} inputMode="numeric" aria-label="Distance"
                placeholder="2000" value={f.distanceText} onChange={(e) => setF({ ...f, distanceText: e.target.value })} />
              <span className="pe-unit">m</span>
            </>
          )}
        </GroupedRow>
        <GroupedRow label="Rate · optional">
          <input className={`grouped-input num${rateIssue ? " pe-invalid" : ""}`} inputMode="numeric" aria-label="Rate" placeholder="Any"
            value={f.rateText} onChange={(e) => setF({ ...f, rateText: e.target.value })} />
        </GroupedRow>
      </GroupedCard>
      <p className="pe-heading">Note · optional</p>
      <GroupedCard>
        <GroupedRow label="Note">
          <input className="grouped-input" aria-label="Note" placeholder="Steady, UT2" maxLength={120} value={f.note}
            onChange={(e) => setF({ ...f, note: e.target.value })} />
        </GroupedRow>
      </GroupedCard>
      {(valueProblem ?? rateIssue) && <p className="form-error" role="alert">{valueProblem ?? rateIssue}</p>}
      {onRemove && (
        <>
          <div className="form-gap" />
          <GroupedCard>
            <button type="button" className="grouped-button form-link-destructive" onClick={onRemove}>
              <div className="grouped-row pe-centred"><span className="grouped-row-label">Remove erg piece</span></div>
            </button>
          </GroupedCard>
        </>
      )}
    </section>
  );
}
