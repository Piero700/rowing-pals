import type { ReactNode } from "react";
import { useVersion } from "../version/VersionContext";

/** The Save / Post button, with (new version only) one line above it saying who is notified. The old version gets the
 * button alone, exactly as before. */
export function SaveArea({ summary, children }: { summary: string | null; children: ReactNode }) {
  const { version } = useVersion();
  if (version !== "new" || summary === null) return <>{children}</>;
  return (
    <div className="pe-save-area">
      <p className="notify-summary num" aria-live="polite">{summary}</p>
      {children}
    </div>
  );
}
