import { useState } from "react";
import { ReasonSheet } from "./ReasonSheet";

/** A note with Available or Yes ("Only the first hour"): added after the answer, so the answer itself stays one click. */
export function AnswerNote({ title, note, busy, onSave }: { title: string; note: string | null; busy: boolean; onSave: (note: string) => void }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <ReasonSheet
        title={title}
        label="Note (optional)"
        initial={note ?? ""}
        onCancel={() => setEditing(false)}
        onSave={(text) => {
          setEditing(false);
          onSave(text);
        }}
      />
    );
  }
  return (
    <div className="week-note">
      {note && <span className="week-sub">“{note}”</span>}
      <button className="week-text-button" type="button" disabled={busy} onClick={() => setEditing(true)}>
        {note ? "Edit note" : "Add a note"}
      </button>
    </div>
  );
}
