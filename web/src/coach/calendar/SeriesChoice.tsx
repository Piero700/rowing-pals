import { useEffect, useId } from "react";

export interface Choice {
  label: string;
  onChoose: () => void;
  destructive?: boolean;
}

/** A small question over the page (the iPhone's confirmationDialog and alert): a title, a line of explanation, the
 * choices, and a way out. Used for "Save the change for…" on a series and for the two cancel confirmations. */
export function SeriesChoice({
  title, message, choices, dismissLabel, onDismiss,
}: { title: string; message: string; choices: Choice[]; dismissLabel: string; onDismiss: () => void }) {
  const heading = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);
  return (
    <div className="pe-scrim">
      <div className="pe-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <h2 id={heading}>{title}</h2>
        <p>{message}</p>
        <div className="pe-dialog-buttons">
          {choices.map((c) => (
            <button
              key={c.label}
              type="button"
              className={`pe-dialog-button${c.destructive ? " pe-dialog-button-destructive" : ""}`}
              onClick={c.onChoose}
            >
              {c.label}
            </button>
          ))}
          <button type="button" className="pe-dialog-button" onClick={onDismiss}>{dismissLabel}</button>
        </div>
      </div>
    </div>
  );
}
