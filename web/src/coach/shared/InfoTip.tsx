import { useId, useState } from "react";
import { hintsVisible } from "./hintStore";

export const RIGGING_HINT = "Rigging: how the boat is set up for each seat (stroke side or bow side).";
export const BOAT_TYPE_HINT = "Boat type: how many rowers, whether it has a cox, and sculling or sweep.";

/** A heading's ⓘ, always there: it opens and closes one line about a specialist word. Open by itself for the first 7 days. */
export function InfoTip({ about, text, now }: { about: string; text: string; now?: Date }) {
  const [open, setOpen] = useState(() => hintsVisible(now ?? new Date()));
  const id = useId();
  return (
    <>
      <button type="button" className="d-info" aria-label={`About ${about}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span aria-hidden="true">ⓘ</span>
      </button>
      <p id={id} className="form-notice" hidden={!open}>{text}</p>
    </>
  );
}
