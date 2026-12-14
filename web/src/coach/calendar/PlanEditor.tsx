import { useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { detail, title } from "../rules/planRules";
import type { PlanErgPiece, PlanExercise, PlanItem, PracticeKind } from "../rules/calendarTypes";
import { ErgForm, ExerciseForm, Stepper } from "./PlanItemForms";
import { ROUNDS_RANGE, moveEntry, newEntry, swapEntries, type PlanEntry } from "./practiceEditorModel";

type Editing = { entryId: string | null; what: "exercise" | "erg"; item: PlanItem | null };

/** The Plan card of a weights or mixed session's editor (PracticePlanSection; decision 116): one row per item in order,
 * changed by opening it, moved with ↑ ↓ (or dragged), then Add exercise, Add erg piece (mixed only) and, in a mixed
 * session, how many rounds. */
export function PlanEditor({
  kind, plan, rounds, onPlan, onRounds,
}: { kind: PracticeKind; plan: PlanEntry[]; rounds: number; onPlan: (plan: PlanEntry[]) => void; onRounds: (n: number) => void }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);

  const save = (item: PlanItem, entryId: string | null) => {
    onPlan(entryId === null ? [...plan, newEntry(item)] : plan.map((e) => (e.id === entryId ? { ...e, item } : e)));
    setEditing(null);
  };
  const remove = (entryId: string) => {
    onPlan(plan.filter((e) => e.id !== entryId));
    setEditing(null);
  };

  return (
    <>
      <section className="pe-group" aria-label="Plan">
        <h2 className="pe-heading">Plan</h2>
        <GroupedCard>
          {plan.length === 0 && <p className="pe-empty">{kind === "mixed" ? "No exercises or erg pieces yet" : "No exercises yet"}</p>}
          {plan.map((entry, index) => (
            <div key={entry.id} className="pe-plan-row" draggable
              onDragStart={() => setDragged(entry.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragged) onPlan(moveEntry(plan, dragged, entry.id));
                setDragged(null);
              }}>
              <button type="button" className="pe-plan-open"
                onClick={() => setEditing({ entryId: entry.id, what: entry.item.type, item: entry.item })}>
                <span>{title(entry.item)}</span>
                <span className="pe-plan-detail num">{detail(entry.item)}</span>
              </button>
              <button type="button" className="pe-icon-button" aria-label="Move up" title="Move up" disabled={index === 0}
                onClick={() => onPlan(swapEntries(plan, index, -1))}>↑</button>
              <button type="button" className="pe-icon-button" aria-label="Move down" title="Move down" disabled={index === plan.length - 1}
                onClick={() => onPlan(swapEntries(plan, index, 1))}>↓</button>
            </div>
          ))}
          <button type="button" className="pe-add" onClick={() => setEditing({ entryId: null, what: "exercise", item: null })}>
            Add exercise
          </button>
          {kind === "mixed" && (
            <button type="button" className="pe-add" onClick={() => setEditing({ entryId: null, what: "erg", item: null })}>
              Add erg piece
            </button>
          )}
        </GroupedCard>
        {plan.length > 1 && <p className="form-notice">Drag a row to move it, or use ↑ and ↓.</p>}
      </section>

      {editing?.what === "exercise" && (
        <ExerciseForm key={editing.entryId ?? "new"} original={editing.item as PlanExercise | null}
          onSave={(e) => save(e, editing.entryId)} onCancel={() => setEditing(null)}
          onRemove={editing.entryId ? () => remove(editing.entryId!) : null} />
      )}
      {editing?.what === "erg" && (
        <ErgForm key={editing.entryId ?? "new"} original={editing.item as PlanErgPiece | null}
          onSave={(p) => save(p, editing.entryId)} onCancel={() => setEditing(null)}
          onRemove={editing.entryId ? () => remove(editing.entryId!) : null} />
      )}

      {kind === "mixed" && (
        <section className="pe-group">
          <GroupedCard>
            <Stepper label="Rounds" noun="rounds" value={rounds} {...ROUNDS_RANGE} onChange={onRounds} />
          </GroupedCard>
          <p className="form-notice">The whole plan, start to finish, this many times.</p>
        </section>
      )}
    </>
  );
}
