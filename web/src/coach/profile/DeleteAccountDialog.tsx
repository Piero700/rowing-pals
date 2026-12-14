import { useId, useRef, useState } from "react";
import { useDialog } from "../shared/useDialog";

/** Delete your account (SettingsView's confirmation, same words). `onDelete` makes the `delete-account` call; its error is
 * shown here as it comes and the dialog stays open. */
export function DeleteAccountDialog({ onDelete, onClose }: { onDelete: () => Promise<void>; onClose: () => void }) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy, initial: cancel });

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await onDelete();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t delete your account.");
      setBusy(false);
    }
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog" role="alertdialog" aria-modal="true" aria-labelledby={heading}>
        <h2 id={heading}>Delete your account?</h2>
        <p>This permanently deletes your account and everything you’ve posted. This can’t be undone.</p>
        {error && <p className="cal-error" role="alert">{error}</p>}
        <div className="pe-dialog-buttons">
          <button type="button" className="pe-dialog-button pe-dialog-button-destructive" disabled={busy} onClick={() => void run()}>
            {busy ? "Deleting…" : "Delete"}
          </button>
          <button ref={cancel} type="button" className="pe-dialog-button" disabled={busy} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
