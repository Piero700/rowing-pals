import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useRef, useState } from "react";
import { getSupabase } from "../../../lib/supabase";
import { isOffline } from "../../../week/saveErrorMessage";
import { addDays, dayLabel, time } from "../../rules/calendarRules";
import { countText, periodText } from "../../shared/display";
import { LoadError } from "../../shared/LoadError";
import { useDialog } from "../../shared/useDialog";
import { CalIcon } from "../CalIcons";
import type { MonthData } from "../calendarTypes";
import { LOOK } from "../v2/sessionLook";
import { copyRows, uncopiedOutings, type CopyRow } from "./copyWeek";
import { copySessions, loadCopyWeeks } from "./planService";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Copy last week (decision 133): the sessions of the week before `week`, ticked, then copied together. Nothing is made
 * before the button at the foot. `inView` leaves out the squads not being looked at. */
export function CopyWeekDialog({ clubId, week, now, inView, filtered, client, onCopied, onClose }: {
  clubId: string; week: Date; now?: Date; inView: (data: MonthData) => MonthData; filtered: boolean; client?: SupabaseClient;
  onCopied: (count: number) => void; onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLFormElement>(null);
  const [rows, setRows] = useState<CopyRow[] | null>(null);
  const [left, setLeft] = useState(0);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useDialog(root, onClose, { busy });

  const weekTime = week.getTime();
  useEffect(() => {
    let current = true;
    setLoadError(null);
    loadCopyWeeks(client ?? getSupabase(), clubId, new Date(weekTime)).then(
      ({ before, target }) => {
        if (!current) return;
        // What is already there counts whoever it is for.
        const found = copyRows(new Date(weekTime), inView(before), target, now ?? new Date());
        setRows(found);
        setLeft(uncopiedOutings(new Date(weekTime), before));
        setTicked(new Set(found.filter((r) => r.ticked).map((r) => r.id)));
      },
      (e) => current && setLoadError(message(e)),
    );
    return () => {
      current = false;
    };
    // The list is read once, when it opens: a change behind it must not undo the coach's ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, clubId, weekTime, tries]);

  const chosen = (rows ?? []).filter((r) => ticked.has(r.id));
  const toggle = (id: string) => setTicked((t) => {
    const next = new Set(t);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const days = [...new Set((rows ?? []).map((r) => r.day.getTime()))];
  const lastWeek = addDays(week, -7);

  function copy() {
    setBusy(true);
    setError(null);
    copySessions(client ?? getSupabase(), chosen).then(onCopied, (e) => {
      setBusy(false);
      if (!isOffline(e)) {
        setError(`Nothing was copied. ${message(e)}`.trim());
        return;
      }
      // The reply was lost, so it may have worked: what is there now starts unticked.
      setError("Couldn’t reach Rowing Pals, so check the list before copying again. Sessions already in this week aren’t ticked.");
      setRows(null);
      setTries((n) => n + 1);
    });
  }

  return (
    <div className="pe-scrim">
      <form ref={root} className="pe-dialog cw-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && chosen.length > 0) copy();
        }}>
        <h2 id={heading}>Copy last week</h2>
        <p className="num">{periodText(lastWeek, addDays(lastWeek, 6))} into {periodText(week, addDays(week, 6))}. Times, places, squads and plans are copied. Answers, notes and boats aren’t, and no one is notified.</p>
        {filtered && <p>Only the squads in your filter are listed.</p>}
        {loadError !== null && <LoadError what="last week" detail={loadError} onRetry={() => setTries(tries + 1)} />}
        {rows === null && loadError === null && <p aria-busy="true">Loading…</p>}
        {rows?.length === 0 && <p>There was nothing on that can be copied.</p>}
        {days.map((d) => (
          <fieldset key={d} className="cw-day" disabled={busy}>
            <legend className="num">{dayLabel(new Date(d))}</legend>
            {rows!.filter((r) => r.day.getTime() === d).map((r) => (
              <label key={r.id} className={r.blocked ? "cw-row cw-row-blocked" : "cw-row"}>
                <input type="checkbox" checked={ticked.has(r.id)} disabled={r.blocked} onChange={() => toggle(r.id)} />
                <span className="cw-time num">{r.start ? time(r.start) : ""}</span>
                <CalIcon name={LOOK[r.look].icon} />
                <span className="cw-text">
                  <span className="cw-title">{r.title}</span>
                  <span className="cw-detail">{r.squads}{r.note && <> · <span className="cw-note">{r.note}</span></>}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
        {left > 0 && <p className="num">{countText(left, "outing")} that {left === 1 ? "was" : "were"} made as boats only can’t be copied.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="pe-dialog-buttons cw-foot">
          {(rows === null || rows.length > 0) && (
            <button type="submit" className="pe-dialog-button num" disabled={busy || chosen.length === 0}>
              {busy ? "Copying…" : chosen.length === 0 ? "Copy" : `Copy ${countText(chosen.length, "session")}`}
            </button>
          )}
          <button type="button" className="pe-dialog-button" disabled={busy} onClick={onClose}>{rows?.length === 0 ? "Close" : "Cancel"}</button>
        </div>
      </form>
    </div>
  );
}
