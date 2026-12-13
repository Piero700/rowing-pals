import type { ReactNode } from "react";
import { useWide } from "./useWide";

/** A list beside its detail when wide; on a narrow window the detail takes over from the list, with a Back button. */
export function SplitView({ list, detail, onBack }: { list: ReactNode; detail: ReactNode | null; onBack: () => void }) {
  const wide = useWide();
  if (wide) {
    return (
      <div className="coach-split">
        <div className="coach-split-list">{list}</div>
        <div className="coach-split-detail">{detail}</div>
      </div>
    );
  }
  if (detail) {
    return (
      <div className="coach-split-narrow">
        <button className="coach-back" type="button" onClick={onBack}>
          Back
        </button>
        {detail}
      </div>
    );
  }
  return <div className="coach-split-narrow">{list}</div>;
}
