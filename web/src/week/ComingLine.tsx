import { useId, useState } from "react";
import { type Coming, comingText, namesText } from "./coming";

/** How many are coming; a click shows who. */
export function ComingLine({ coming }: { coming: Coming }) {
  const [open, setOpen] = useState(false);
  const list = useId();
  if (coming.names.length === 0) return <p className="week-sub week-coming num">{comingText(coming)}</p>;
  return (
    <>
      <button className="week-text-button num" type="button" aria-expanded={open} aria-controls={list} onClick={() => setOpen(!open)}>
        {comingText(coming)}
      </button>
      <p className="week-sub week-names num" id={list} hidden={!open}>{namesText(coming)}</p>
    </>
  );
}
