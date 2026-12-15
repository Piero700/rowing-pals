import { useEffect, useRef, useState } from "react";
import { ReasonSheet } from "./ReasonSheet";

/** A note with Available or Yes ("Only the first hour"): added after the answer, so the answer itself stays one click. The
 * box stays open, with what was typed, until it is saved. `onSave` says whether it was. */
export function AnswerNote({ title, note, busy, onSave }: { title: string; note: string | null; busy: boolean; onSave: (note: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  // The keyboard goes back to the button the box came from.
  useEffect(() => {
    if (!editing && opened.current) button.current?.focus();
    opened.current = editing;
  }, [editing]);
  if (editing) {
    return (
      <ReasonSheet
        title={title}
        label="Note (optional)"
        initial={note ?? ""}
        busy={busy}
        onCancel={() => setEditing(false)}
        onSave={(text) => void onSave(text).then((saved) => saved && setEditing(false))}
      />
    );
  }
  return (
    <div className="week-note">
      {note && <span className="week-sub">“{note}”</span>}
      <button ref={button} className="week-text-button" type="button" disabled={busy} onClick={() => setEditing(true)}>
        {note ? "Edit note" : "Add a note"}
      </button>
    </div>
  );
}
