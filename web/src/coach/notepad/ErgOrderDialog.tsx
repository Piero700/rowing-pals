// Port of ErgOrderSheet (decision 96): putting the notepad's rowers in erg order. On the web it's tap-then-tap: choose a
// rower, then choose where they go. Next walks down this order; it's saved with the page, for every coach.
import { useId, useRef, useState } from "react";
import { useDialog } from "../shared/useDialog";
import type { NotepadRower } from "./useNotepad";

export function ErgOrderDialog({ rowers, onMove, onClose }: { rowers: NotepadRower[]; onMove: (from: number, to: number) => void; onClose: () => void }) {
  const heading = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  useDialog(root, onClose, { initial: done });

  function choose(index: number) {
    if (picked === null) return setPicked(index);
    // Moving down, the place counts positions before the move (NotepadRules.moved): one past the chosen row.
    if (picked !== index) onMove(picked, index > picked ? index + 1 : index);
    setPicked(null);
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog np-order" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <h2 id={heading}>Erg order</h2>
        <ol className="np-order-list">
          {rowers.map((rower, index) => (
            <li key={rower.id}>
              <button
                type="button" className={`np-order-row${picked === index ? " np-selected" : ""}`} aria-pressed={picked === index}
                onClick={() => choose(index)}
              >
                <span className="np-erg num">{index + 1}</span>
                <span>{rower.name}</span>
              </button>
            </li>
          ))}
        </ol>
        <p>
          {picked === null
            ? "Choose a rower, then choose where they go to match the ergs. Next walks down this order, and every coach sees it."
            : `Now choose where ${rowers[picked]?.name ?? "they"} goes.`}
        </p>
        <div className="pe-dialog-buttons">
          <button ref={done} type="button" className="pe-dialog-button" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
