import { useEffect, useRef, useState } from "react";

/** An optional reason for Can't, or note with Available, that only the club's coaches see. */
export function ReasonSheet({
  title,
  label = "Reason (optional)",
  initial,
  busy = false,
  onSave,
  onCancel,
}: {
  title: string;
  label?: string;
  initial: string;
  busy?: boolean;
  onSave: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <div className="week-sheet" role="dialog" aria-label={title} onKeyDown={(e) => e.key === "Escape" && !busy && onCancel()}>
      <input
        ref={input}
        className="week-sheet-input"
        aria-label={label}
        placeholder={label}
        value={reason}
        maxLength={200}
        onChange={(e) => setReason(e.target.value)}
      />
      <p className="form-notice">Only coaches see this.</p>
      <div className="week-actions">
        <button className="week-pill" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="week-pill week-pill-on" type="button" disabled={busy} onClick={() => onSave(reason)}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}
