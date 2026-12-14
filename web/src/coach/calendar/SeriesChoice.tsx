import { Fragment, useId, useRef } from "react";
import { useDialog } from "../shared/useDialog";

export interface Choice {
  label: string;
  onChoose: () => void;
  destructive?: boolean;
  /** Who is told if this is chosen (new version only; callers leave it out in the old one). */
  summary?: string;
}

/** A small question over the page (the iPhone's confirmationDialog and alert): a title, a line of explanation, the
 * choices, and a way out. Used for "Save the change for…" on a series and for the two cancel confirmations. */
export function SeriesChoice({
  title, message, choices, dismissLabel, onDismiss,
}: { title: string; message: string; choices: Choice[]; dismissLabel: string; onDismiss: () => void }) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const dismissButton = useRef<HTMLButtonElement>(null);
  // Focus goes to the way out (the safe choice for a destructive question) and back to what opened the question.
  useDialog(root, onDismiss, { initial: dismissButton });
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <h2 id={heading}>{title}</h2>
        {message !== "" && <p>{message}</p>}
        <div className="pe-dialog-buttons">
          {choices.map((c, i) => (
            <Fragment key={c.label}>
              <button
                type="button"
                className={`pe-dialog-button${c.destructive ? " pe-dialog-button-destructive" : ""}`}
                aria-describedby={c.summary ? `${heading}-choice-${i}` : undefined}
                onClick={c.onChoose}
              >
                {c.label}
              </button>
              {c.summary && <p id={`${heading}-choice-${i}`} className="notify-summary num">{c.summary}</p>}
            </Fragment>
          ))}
          <button ref={dismissButton} type="button" className="pe-dialog-button" onClick={onDismiss}>{dismissLabel}</button>
        </div>
      </div>
    </div>
  );
}
