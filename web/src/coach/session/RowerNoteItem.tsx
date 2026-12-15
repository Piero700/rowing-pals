import { useState, type ReactNode } from "react";
import { SeriesChoice } from "../calendar/SeriesChoice";
import type { RowerNote } from "./sessionService";

/** How long a note about a rower may be. */
export const MAX_ROWER_NOTE = 2_000;

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** One note about a rower, with Edit and Delete for those who may. `head` says who or when; `draft` is what is being typed
 *  into it, kept by the page so its leave guard knows. */
export function RowerNoteItem({ note, rower, head, mayChange, draft, setDraft, deleteMessage = "It can’t be brought back.", onSave, onDelete }: {
  note: RowerNote; rower: string; head: ReactNode; mayChange: boolean; draft: string | null; setDraft: (text: string | null) => void;
  deleteMessage?: string; onSave: (text: string) => Promise<void>; onDelete: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>, what: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setDraft(null);
    } catch (e) {
      setError(`Couldn’t ${what} the note. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="ss-note-item">
      <div className="ss-note-head">{head}</div>
      {draft === null ? <p className="ss-note-text">{note.text}</p> : (
        <textarea className="np-textarea" aria-label={`Note about ${rower}`} rows={3} maxLength={MAX_ROWER_NOTE} readOnly={busy} value={draft} onChange={(e) => setDraft(e.target.value)} />
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {mayChange && (
        <div className="ss-note-actions">
          {draft === null ? (
            <>
              <button type="button" className="cal-text-button" aria-label={`Edit the note about ${rower}`} onClick={() => setDraft(note.text)}>Edit</button>
              <button type="button" className="cal-text-button ss-danger" aria-label={`Delete the note about ${rower}`} disabled={busy} onClick={() => setAsking(true)}>Delete</button>
            </>
          ) : (
            <>
              <button type="button" className="cal-text-button" disabled={busy || draft.trim() === ""} onClick={() => void run(() => onSave(draft), "save")}>Save</button>
              <button type="button" className="cal-text-button" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
            </>
          )}
        </div>
      )}
      {asking && (
        <SeriesChoice title={`Delete this note about ${rower}?`} message={deleteMessage}
          choices={[{ label: "Delete", destructive: true, onChoose: () => {
            setAsking(false);
            void run(onDelete, "delete");
          } }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </li>
  );
}
