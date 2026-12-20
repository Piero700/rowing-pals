import { useEffect, useRef, useState } from "react";

/** I’ve paid: how they paid (optional), for the treasurer to check. Nothing is paid through the app. */
export function PaidSheet({ title, busy, onSend, onCancel }: { title: string; busy: boolean; onSend: (how: string) => void; onCancel: () => void }) {
  const [how, setHow] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <div className="week-sheet" role="dialog" aria-label={`I’ve paid: ${title}`} onKeyDown={(e) => e.key === "Escape" && !busy && onCancel()}>
      <input
        ref={input}
        className="week-sheet-input"
        aria-label="How you paid (optional)"
        placeholder="How you paid (optional)"
        value={how}
        maxLength={200}
        onChange={(e) => setHow(e.target.value)}
      />
      <p className="form-notice">Bank transfer, cash to the treasurer… They check it, then mark it paid.</p>
      <div className="go-buttons">
        <button className="go-action go-action-plain" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="go-action go-action-main" type="button" disabled={busy} onClick={() => onSend(how)}>{busy ? "Sending…" : "I’ve paid"}</button>
      </div>
    </div>
  );
}
