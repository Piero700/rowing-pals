// Port of NotepadEntryBar (decision 96): the bar while a box is being filled. Who and which piece, Split or Time (Metres for
// a time piece), the number typed in DurationField — 1 4 4 . 6 reads "1:44.6" (decisions 53, 56) — an optional rate,
// Sat out, Clear for a score already on the page, and Next, which saves and moves down to the next erg, then on to the
// next piece. Return in any field is Next; Escape closes the bar. When the bar closes (Done, Close or Escape) the keys go
// back to the box that was being filled.
import { useEffect, useRef } from "react";
import { DurationField } from "../../components/DurationField";
import { spotKey, type EntryMode } from "../rules/notepadRules";
import type { Notepad } from "./useNotepad";

const LABELS: Record<EntryMode, string> = { split: "Split", time: "Time", metres: "Metres" };

export function NotepadEntryBar({ np }: { np: Notepad }) {
  const bar = useRef<HTMLFormElement>(null);
  const selection = np.selection;
  const key = selection ? `${spotKey(selection)}-${np.mode}` : "";
  // The score field takes the keys as soon as a box is chosen, or Next moves on.
  useEffect(() => {
    bar.current?.querySelector<HTMLInputElement>(".np-score input, input.np-score")?.focus();
  }, [key]);
  const editing = useRef<string | null>(null);
  const spot = selection ? spotKey(selection) : null;
  useEffect(() => {
    if (spot !== null) {
      editing.current = spot;
      // The bar covers the foot of the page and the names cover the table's left: the box has to show clear of both.
      const box = document.querySelector<HTMLElement>(`[data-spot="${spot}"]`);
      if (!box) return;
      box.style.scrollMarginBottom = `${(bar.current?.offsetHeight ?? 0) * 1.1}px`;
      box.style.scrollMarginLeft = `${box.closest("tr")?.querySelector<HTMLElement>(".np-name")?.offsetWidth ?? 0}px`;
      box.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
    else if (editing.current !== null) {
      document.querySelector<HTMLElement>(`[data-spot="${editing.current}"]`)?.focus();
      editing.current = null;
    }
  }, [spot]);
  if (!selection) return null;
  const bad = np.hasTyped && np.typedEntry === null;

  return (
    <form
      ref={bar} className="np-entry" aria-label="Score"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        np.closeEntry();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void np.next();
      }}
    >
      <div className="np-entry-head">
        <div className="np-entry-text">
          <span className="np-entry-title">{np.selectionTitle}</span>
          <span className="np-meta num">{np.selectionNote}</span>
        </div>
        <button type="button" className="cal-pill-button" onClick={np.closeEntry}>Close</button>
      </div>
      {/* A posted box has nothing to type: the post is used. */}
      {!np.isPosted && (
        <>
          {np.modes.length > 1 && (
            <div className="pe-chips np-modes" role="group" aria-label="Type">
              {np.modes.map((m) => (
                <button key={m} type="button" className="cmp-seg" aria-pressed={np.mode === m} onClick={() => np.setMode(m)}>{LABELS[m]}</button>
              ))}
            </div>
          )}
          <div className="np-entry-fields">
            <label className="np-field">
              <span className="np-meta">{LABELS[np.mode]}</span>
              {np.mode === "metres" ? (
                <input
                  key={key} className="grouped-field np-score num" aria-label="Metres" inputMode="numeric" autoComplete="off" placeholder="0"
                  value={np.metresText} onChange={(e) => np.setMetresText(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              ) : (
                <span className="np-score">
                  <DurationField key={key} valueMs={np.durationMs} onChange={np.setDurationMs} allowsTenths label={LABELS[np.mode]} placeholder="0:00.0" />
                </span>
              )}
              <span className={`np-meta num${bad ? " np-warn" : ""}`} role={bad ? "alert" : undefined}>{np.typedHint}</span>
            </label>
            <label className="np-field np-rate">
              <span className="np-meta">Rate</span>
              <input
                className="grouped-field num" aria-label="Rate" inputMode="numeric" autoComplete="off" placeholder="–" value={np.rateText}
                onChange={(e) => np.setRateText(e.target.value.replace(/\D/g, "").slice(0, 2))}
              />
            </label>
          </div>
        </>
      )}
      <div className="np-entry-buttons">
        {!np.isPosted && <button type="button" className="cal-pill-button" onClick={() => void np.markSatOut()}>Sat out</button>}
        {np.canClear && <button type="button" className="cal-pill-button" onClick={() => void np.clearScore()}>{np.isPosted ? "Clear the typed one" : "Clear"}</button>}
        <button type="submit" className="np-next">{np.nextTitle}</button>
      </div>
      {np.error && <p className="form-error" role="alert">{np.error}</p>}
    </form>
  );
}
