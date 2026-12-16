// Cancel session, or Delete for what has no cancelling (decision 136): one red button that says what it takes off, then
// asks first. The session's panel beside the week and its own page both use it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { deleteWaterSession } from "../boats/boatService";
import { announce } from "../shared/announce";
import { deleteWorkout } from "../workouts/workoutService";
import { cancelPractice, deleteEvent, lastInSeries } from "./calendarService";
import { CalIcon } from "./CalIcons";
import { changeNotifySummary, seriesDates } from "./notifySummary";
import { SeriesChoice } from "./SeriesChoice";

export type TakeOffTarget =
  | { kind: "practice"; id: string; startsAt: Date; seriesId: string | null; rowers: number; hasBoats: boolean; hasErgs: boolean }
  /** `asksUntil`: when the session that asks about it starts, if one does. */
  | { kind: "erg"; id: string; title: string; asksUntil: Date | null }
  | { kind: "race" | "event"; id: string; title: string }
  | { kind: "outing"; id: string };

const LABEL = { practice: "Cancel session", erg: "Delete erg session", race: "Delete race", event: "Delete event", outing: "Delete outing" } as const;
const DONE = { practice: "Session cancelled.", erg: "Erg session deleted.", race: "Race deleted.", event: "Event deleted.", outing: "Outing deleted." } as const;
const DELETE_ERG = "It disappears for everyone it was set for, and its scores and notes go with it. Test times already saved stay. Posts already linked to it stay, unlinked.";

function question(t: Exclude<TakeOffTarget, { kind: "practice" }>, now: Date): [title: string, message: string] {
  if (t.kind === "erg") return [`Delete ${t.title}?`, t.asksUntil && now < t.asksUntil ? `${DELETE_ERG} Anyone who answered is told it’s off.` : DELETE_ERG];
  if (t.kind === "outing") return ["Delete this outing?", "Its boats go too, and come off the Feed of everyone in them."];
  return [`Delete ${t.title}?`, "It comes off everyone’s calendar, with every answer to it."];
}

export function TakeOff({ target: t, client, now, onDone }: { target: TakeOffTarget; client?: SupabaseClient; now?: Date; onDone: () => void }) {
  const [asking, setAsking] = useState<{ later: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = LABEL[t.kind];
  const failed = (what: string, e: unknown) => setError(`${what} ${e instanceof Error ? e.message : ""}`.trim());

  async function ask() {
    setError(null);
    if (t.kind !== "practice" || !t.seriesId) {
      setAsking({ later: 0 });
      return;
    }
    setBusy(true);
    try {
      const last = await lastInSeries(client ?? getSupabase(), t.seriesId);
      setAsking({ later: last ? seriesDates(t.startsAt, last.startsAt).length - 1 : 0 });
    } catch (e) {
      failed("Couldn’t read the rest of the series.", e);
    } finally {
      setBusy(false);
    }
  }

  async function takeOff(restOfSeries: boolean) {
    setAsking(null);
    setBusy(true);
    setError(null);
    try {
      const db = client ?? getSupabase();
      if (t.kind === "practice") await cancelPractice(db, t.id, restOfSeries);
      else if (t.kind === "erg") await deleteWorkout(db, t.id);
      else if (t.kind === "outing") await deleteWaterSession(db, t.id);
      else await deleteEvent(db, t.id);
      announce(DONE[t.kind]);
      onDone();
    } catch (e) {
      failed(t.kind === "practice" ? "Couldn’t cancel the session." : "Couldn’t delete it.", e);
    } finally {
      setBusy(false);
    }
  }

  const dismiss = { dismissLabel: "Keep it", onDismiss: () => setAsking(null) };
  const [title, message] = t.kind === "practice" ? ["", ""] : question(t, now ?? new Date());
  return (
    <div className="to">
      <button type="button" className="to-button" disabled={busy} onClick={() => void ask()}><CalIcon name={t.kind === "practice" ? "block" : "trash"} />{label}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
      {asking && t.kind === "practice" && (
        <SeriesChoice title="Cancel this session?"
          message={[
            "It’s crossed out on your week, and comes off the rowers’ calendars.",
            t.hasBoats ? "The boats planned for it go too. Saved crews stay." : null,
            t.hasErgs ? "The erg session in it stays set." : null,
          ].filter(Boolean).join(" ")}
          choices={[
            { label: asking.later > 0 ? "This session only" : "Cancel session", destructive: true, onChoose: () => void takeOff(false),
              summary: changeNotifySummary({ action: "cancel", practices: 1, rowers: t.rowers, remind: true }) },
            ...(asking.later > 0 ? [{ label: "This and the rest of the series", destructive: true, onChoose: () => void takeOff(true),
              summary: changeNotifySummary({ action: "cancel", practices: asking.later + 1, rowers: t.rowers, remind: true }) }] : []),
          ]}
          {...dismiss} />
      )}
      {asking && t.kind !== "practice" && (
        <SeriesChoice title={title} message={message} choices={[{ label: "Delete", destructive: true, onChoose: () => void takeOff(false) }]} {...dismiss} />
      )}
    </div>
  );
}
