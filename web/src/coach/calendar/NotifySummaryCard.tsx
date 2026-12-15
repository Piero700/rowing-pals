import type { ReactNode } from "react";

/** The Save / Post button, with one line above it saying who is notified. */
export function SaveArea({ summary, children }: { summary: string | null; children: ReactNode }) {
  if (summary === null) return <>{children}</>;
  return (
    <div className="pe-save-area">
      <p className="notify-summary num" aria-live="polite">{summary}</p>
      {children}
    </div>
  );
}
