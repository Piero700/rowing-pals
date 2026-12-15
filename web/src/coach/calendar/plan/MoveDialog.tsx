import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useRef, useState } from "react";
import { getSupabase } from "../../../lib/supabase";
import { isOffline } from "../../../week/saveErrorMessage";
import { dayLabel, dayText, parseDay, time } from "../../rules/calendarRules";
import { countText } from "../../shared/display";
import { useDialog } from "../../shared/useDialog";
import { lastInSeries } from "../calendarService";
import { changeNotifySummary, seriesDates } from "../notifySummary";
import { moveEffects, moveHeading, moveProblem, type MoveTarget } from "./moveRules";
import { moveSession } from "./planService";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Asks before a session moves to another day (decision 133). `to` is the day it was dropped on; without it (Move to…)
 * the day is chosen here. One in a series asks whether the rest move too. */
export function MoveDialog({ target, to, now, client, onMoved, onClose }: {
  target: MoveTarget; to?: Date; now?: Date; client?: SupabaseClient; onMoved: (day: Date) => void; onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const dismiss = useRef<HTMLButtonElement>(null);
  const [day, setDay] = useState(to ?? target.day);
  // How many later ones are in its series: null while that is read, or when it can't be.
  const [later, setLater] = useState<number | null>(target.seriesId ? null : 0);
  const [reading, setReading] = useState(target.seriesId !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Dropped, the way out has the keyboard; chosen here, the day does.
  useDialog(root, onClose, { busy, initial: to ? dismiss : first });

  const { seriesId, start } = target;
  useEffect(() => {
    if (!seriesId || !start) return;
    let current = true;
    lastInSeries(client ?? getSupabase(), seriesId).then(
      (last) => current && setLater(last ? Math.max(0, seriesDates(start, last.startsAt).length - 1) : 0),
      () => undefined,
    ).then(() => current && setReading(false));
    return () => {
      current = false;
    };
  }, [client, seriesId, start]);

  const moment = now ?? new Date();
  const problem = moveProblem(target, day, moment);
  const same = dayText(day) === dayText(target.day);
  const inSeries = seriesId !== null && later !== 0;

  function move(rest: boolean) {
    setBusy(true);
    setError(null);
    moveSession(client ?? getSupabase(), target, day, rest).then(() => onMoved(day), (e) => {
      setError(isOffline(e) ? "Couldn’t reach Rowing Pals, so it may have moved. Check the week before trying again." : `It didn’t move. ${message(e)}`.trim());
      setBusy(false);
    });
  }

  const choice = (label: string, rest: boolean, detail: string | null) => (
    <>
      <button type="button" className="pe-dialog-button" disabled={busy || reading || problem !== null} onClick={() => move(rest)}>{busy ? "Moving…" : label}</button>
      {detail && <p className="notify-summary num">{detail}</p>}
    </>
  );
  const told = (sessions: number) => (target.kind === "workout" ? null : changeNotifySummary({ action: "change", practices: sessions, rowers: target.rowers, remind: true }));

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <h2 id={heading} className="num">{moveHeading(target, day)}</h2>
        <p className="num">{[target.title, dayLabel(target.day), target.start ? time(target.start) : null].filter(Boolean).join(" · ")}</p>
        {!to && (
          <label className="mv-day">
            <span>New day</span>
            <input ref={first} className="grouped-input num" type="date" value={dayText(day)} min={dayText(moment)} disabled={busy}
              onChange={(e) => {
                const chosen = parseDay(e.target.value);
                if (chosen) setDay(chosen);
              }} />
          </label>
        )}
        {problem === null && <p className="num">{moveEffects(target).join(" ")}</p>}
        {problem !== null && !same && <p className="form-error" role="alert">{problem}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="pe-dialog-buttons">
          {inSeries ? (
            <>
              {choice("This one only", false, told(1))}
              {choice("This and the rest", true, later === null ? "Every later session in the series moves by as many days, and its answers are asked for again."
                : `${countText(later + 1, "session")} move by as many days, and rowers are asked again for each.`)}
            </>
          ) : choice("Move", false, told(1))}
          <button ref={dismiss} type="button" className="pe-dialog-button" disabled={busy} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
