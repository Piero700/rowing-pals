// The "Counts as their 2k" column, the line under the table with Save test times, and the list of who will change that it
// opens (decision 130).
import { useEffect, useId, useRef } from "react";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { useDialog } from "../shared/useDialog";
import { LoadError } from "../shared/LoadError";
import type { TestTimes } from "./useTestTimes";
import { metresText } from "../../lib/format";

const times = (n: number) => (n === 1 ? "1 test time" : `${n} test times`);

/** The column's heading with the switch for everybody. */
export function CountsHeading({ tests }: { tests: TestTimes }) {
  const box = useRef<HTMLInputElement>(null);
  const { open, toSave } = tests;
  const some = toSave > 0 && toSave < open.length;
  useEffect(() => {
    if (box.current) box.current.indeterminate = some;
  }, [some]);
  return (
    <label className="er-switch">
      <span>{`Counts as their ${tests.test?.label ?? "test"}`}</span>
      {open.length > 0 && (
        <input ref={box} type="checkbox" className="pe-toggle" aria-label={`Everyone’s counts as their ${tests.test?.label ?? "test"}`}
          checked={toSave === open.length} disabled={!tests.ready || tests.busy} onChange={(e) => tests.setCounts(open, e.target.checked)} />
      )}
    </label>
  );
}

export function CountsCell({ tests, rowerId, name }: { tests: TestTimes; rowerId: string; name: string }) {
  const { cell, saved, isSaved, counts } = tests.of(rowerId);
  if (isSaved) return <span className="er-saved">Saved</span>;
  // Saved from here before, then changed, cleared or overtaken by their post: say what is still on the board.
  const still = saved !== null && <Link className="er-sub num" to={links.rower(rowerId)} title={`${name}’s test times`}>{`Saved as ${saved}`}</Link>;
  if (cell.kind === "ready") {
    return (
      <span className="er-switch">
        {still}
        <input type="checkbox" className="pe-toggle" aria-label={`${name}: counts as their ${tests.test?.label ?? "test"}`} checked={counts}
          disabled={!tests.ready || tests.busy} onChange={(e) => tests.setCounts([rowerId], e.target.checked)} />
      </span>
    );
  }
  if (still) return still;
  if (cell.kind === "posted") return <span className="np-meta" title="Their own post counts by itself">Their post</span>;
  if (cell.kind === "needs") return <span className="np-meta">{cell.what === "time" ? "Needs a time" : "Needs metres"}</span>;
  if (cell.kind === "clash") return <span className="np-meta num" title="The board can’t tell it from that distance’s own test">{`${metresText(cell.distanceM)} can’t be saved`}</span>;
  return <span className="np-faint">–</span>;
}

/** Under the table: how many are ready, and Save test times. */
export function TestTimesBar({ tests }: { tests: TestTimes }) {
  const { toSave, open } = tests;
  if (tests.loadError) return <LoadError what="the rowers’ test times" detail={tests.loadError} onRetry={tests.retry} />;
  return (
    <div className="er-tests">
      <p className="np-meta num">
        {!tests.ready ? "Reading the rowers’ test times…"
          : open.length === 0 ? `Type a ${tests.test?.target.kind === "duration" ? "rower’s metres" : "rower’s time"} to count it as their ${tests.test?.label}.`
            : `${times(toSave)} ready. Nothing goes on the ${tests.test?.label} board until you save.`}
      </p>
      {open.length > 0 && (
        <button type="button" className="cal-pill-button d-primary" disabled={!tests.ready || tests.busy || toSave === 0} onClick={() => void tests.review()}>
          {tests.busy && !tests.pending ? "Checking…" : "Save test times"}
        </button>
      )}
      {tests.error && !tests.pending && <p className="form-error" role="alert">{tests.error}</p>}
    </div>
  );
}

/** Who will change, before anything is saved. */
export function TestTimesDialog({ tests }: { tests: TestTimes }) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useDialog(root, tests.cancel, { busy: tests.busy, initial: cancel });
  const list = tests.pending ?? [];
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog er-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <h2 id={heading}>{list.length === 0 ? "Nothing to save" : `Save ${times(list.length)}?`}</h2>
        {list.length === 0 ? <p>These are already saved, or the rowers have since posted their own.</p> : (
          <ul className="er-changes">
            {list.map((p) => (
              <li key={p.userId}><span className="er-change-who">{p.name} <strong className="num">{p.text}</strong></span><span className="np-meta num">{p.change}</span></li>
            ))}
          </ul>
        )}
        {list.length > 0 && <p className="np-meta">They go on the {tests.test?.label} board as Entered. Photographed results aren’t touched.</p>}
        {tests.error && <p className="form-error" role="alert">{tests.error}</p>}
        <div className="pe-dialog-buttons">
          {list.length > 0 && <button type="button" className="pe-dialog-button" disabled={tests.busy} onClick={() => void tests.save()}>{tests.busy ? "Saving…" : "Save"}</button>}
          <button ref={cancel} type="button" className="pe-dialog-button" disabled={tests.busy} onClick={tests.cancel}>{list.length === 0 ? "Close" : "Cancel"}</button>
        </div>
      </div>
    </div>
  );
}
