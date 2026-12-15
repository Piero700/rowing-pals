import { useState } from "react";

/** An optional reason for Can't, or note with Available, that only the club's coaches see. */
export function ReasonSheet({
  title,
  label = "Reason (optional)",
  initial,
  onSave,
  onCancel,
}: {
  title: string;
  label?: string;
  initial: string;
  onSave: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState(initial);
  return (
    <div className="week-sheet" role="dialog" aria-label={title}>
      <input
        className="week-sheet-input"
        aria-label={label}
        placeholder={label}
        value={reason}
        maxLength={200}
        onChange={(e) => setReason(e.target.value)}
      />
      <p className="form-notice">Only coaches see this.</p>
      <div className="week-actions">
        <button className="week-pill" type="button" onClick={onCancel}>Cancel</button>
        <button className="week-pill week-pill-on" type="button" onClick={() => onSave(reason)}>Save</button>
      </div>
    </div>
  );
}
