import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import { DurationField } from "../../components/DurationField";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { fromLocalInput, toLocalInput } from "../rules/announcementRules";
import { deleteErgEvent, loadErgEvent, saveErgEvent } from "../club/ergEventService";
import { ergEventProblem, pieceLabel } from "../rules/challengeRules";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { useVersion } from "../version/VersionContext";
import { leave } from "./leave";

const message = (e: unknown) => (e instanceof Error ? e.message : "");
const HOUR_MS = 3_600_000;
/** A new event runs three hours from the next whole hour; moving the start past the end moves the end to match. */
const DEFAULT_LENGTH_MS = 3 * HOUR_MS;

interface Form {
  title: string;
  isDistance: boolean;
  /** Metres as typed. */
  distance: string;
  durationMs: number | null;
  /** What's typed in the time box ("" when empty), so a time that can't be read isn't taken for an empty box. */
  timeEntry: string;
  startsAt: Date;
  endsAt: Date;
}

/** What counts as a change: the time box's own entry isn't part of it, only the time it holds. */
const snapshot = ({ timeEntry: _entry, ...rest }: Form): string => JSON.stringify(rest);

const nextHour = (now: Date) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
  return d;
};

/** New erg event, or one to change (ErgEventEditorView, decision 91): Name, the piece (Distance or Time, as a club test is
 * set), Starts and Ends, then Set or Save; editing adds Delete. `eventId` is null for a new one; the page passes it in. */
export function ErgEventEditorPage({ eventId, client, now }: { eventId: string | null; client?: SupabaseClient; now?: Date }) {
  const navigate = useNavigate();
  // The New version styles these pages as dense sub-pages; the Old version keeps its classes.
  const isNewVersion = useVersion().version === "new";
  const sub = isNewVersion ? " d-sub-page" : "";
  const isNew = eventId === null;
  const [form, setForm] = useState<Form | null>(null);
  const [initial, setInitial] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [finished, setFinished] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    const token = ++latest.current;
    setLoadError(null);
    (async () => {
      let fresh: Form;
      if (eventId === null) {
        const start = nextHour(now ?? new Date());
        fresh = { title: "", isDistance: true, distance: "", durationMs: null, timeEntry: "", startsAt: start, endsAt: new Date(start.getTime() + DEFAULT_LENGTH_MS) };
      } else {
        const e = await loadErgEvent(client ?? getSupabase(), eventId);
        fresh = {
          title: e.title, isDistance: e.distanceM !== null, distance: e.distanceM === null ? "" : String(e.distanceM),
          durationMs: e.durationMs, timeEntry: "", startsAt: e.startsAt, endsAt: e.endsAt,
        };
      }
      if (token !== latest.current) return;
      setForm(fresh);
      setInitial(snapshot(fresh));
    })().catch((e) => {
      if (token === latest.current) setLoadError(`Couldn’t load the event. ${message(e)}`.trim());
    });
    return () => {
      latest.current++;
    };
  }, [client, eventId, now, tries]);

  useUnsavedGuard(form !== null && !finished && snapshot(form) !== initial);

  if (!form) {
    return (
      <section className={`coach-page pe-page${sub}`}>
        <div className="pe-head"><h1>{isNew ? "New erg event" : "Erg event"}</h1></div>
        {loadError ? (
          <div className="cal-error-row">
            <p className="form-error" role="alert">{loadError}</p>
            <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
          </div>
        ) : <p className="cal-note" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const change = (patch: Partial<Form>) => setForm((f) => {
    if (!f) return f;
    const next = { ...f, ...patch };
    // Moving the start past the end moves the end three hours on.
    if (patch.startsAt && next.endsAt.getTime() <= next.startsAt.getTime()) next.endsAt = new Date(next.startsAt.getTime() + DEFAULT_LENGTH_MS);
    return next;
  });
  const setKind = (isDistance: boolean) => {
    if (isDistance !== form.isDistance) change({ isDistance, distance: "", durationMs: null, timeEntry: "" });
  };
  const distanceM = form.isDistance && form.distance !== "" ? parseInt(form.distance, 10) : null;
  const durationMs = form.isDistance ? null : form.durationMs;
  const stopper = ergEventProblem({
    title: form.title, isDistance: form.isDistance, distanceM, durationMs, timeTyped: form.timeEntry !== "", startsAt: form.startsAt, endsAt: form.endsAt,
  });
  const piece = distanceM !== null || durationMs !== null ? pieceLabel({ distanceM, durationMs }) : null;

  async function save() {
    if (stopper !== null || !form) return;
    setBusy(true);
    setError(null);
    try {
      const id = await saveErgEvent(client ?? getSupabase(), eventId, { title: form.title, distanceM, durationMs, startsAt: form.startsAt, endsAt: form.endsAt });
      flushSync(() => setFinished(true));
      navigate(`/challenges/event/${id}`, { replace: true });
    } catch (e) {
      setError(`Couldn’t save the event. ${message(e)}`.trim());
      setBusy(false);
    }
  }

  async function remove() {
    setAsking(false);
    if (eventId === null) return;
    setBusy(true);
    setError(null);
    try {
      await deleteErgEvent(client ?? getSupabase(), eventId);
      flushSync(() => setFinished(true));
      // The editor took the place of the event's own page in the history, so going back lands on the list it came from.
      leave(navigate);
    } catch (e) {
      setError(`Couldn’t delete the event. ${message(e)}`.trim());
      setBusy(false);
    }
  }

  return (
    <section className={`coach-page pe-page${sub}`}>
      <div className="pe-head">
        <h1>{isNew ? "New erg event" : "Erg event"}</h1>
        <button type="button" className={isNewVersion ? "pe-save d-primary" : "pe-save"} disabled={busy || stopper !== null} onClick={() => void save()}>{isNew ? "Set" : "Save"}</button>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Name">
            <input className="grouped-input" aria-label="Name" placeholder="Club 2k day" value={form.title} onChange={(e) => change({ title: e.target.value })} />
          </GroupedRow>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <div className="ct-kind" role="group" aria-label="Piece">
          <button type="button" className="cal-pill-button" aria-pressed={form.isDistance} onClick={() => setKind(true)}>Distance</button>
          <button type="button" className="cal-pill-button" aria-pressed={!form.isDistance} onClick={() => setKind(false)}>Time</button>
        </div>
        <GroupedCard>
          {form.isDistance ? (
            <GroupedRow label="Distance">
              <input className="grouped-input num" type="text" inputMode="numeric" autoComplete="off" aria-label="Distance" placeholder="2000" value={form.distance}
                onChange={(e) => change({ distance: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
              <span className="cd-unit">m</span>
            </GroupedRow>
          ) : (
            <GroupedRow label="Time">
              <DurationField label="Time" placeholder="30:00" valueMs={form.durationMs} onChange={(ms) => change({ durationMs: ms })} onEntryChange={(entry) => change({ timeEntry: entry })} />
            </GroupedRow>
          )}
        </GroupedCard>
        <p className="form-notice">
          {piece ? `A ${piece}. The board ranks by ${form.isDistance ? "fastest time" : "furthest distance"}.` : form.isDistance ? "A whole number of metres, e.g. 2000." : "Minutes and seconds, e.g. 30:00."}
        </p>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Starts">
            <input className="grouped-input num" type="datetime-local" aria-label="Starts" value={toLocalInput(form.startsAt)}
              onChange={(e) => { const d = fromLocalInput(e.target.value); if (d) change({ startsAt: d }); }} />
          </GroupedRow>
          <GroupedRow label="Ends">
            <input className="grouped-input num" type="datetime-local" aria-label="Ends" min={toLocalInput(form.startsAt)} value={toLocalInput(form.endsAt)}
              onChange={(e) => { const d = fromLocalInput(e.target.value); if (d) change({ endsAt: d }); }} />
          </GroupedRow>
        </GroupedCard>
        <p className="form-notice">{`A piece posted during it, or up to six hours after, can count: the rower turns on “Count for ${form.title === "" ? "this event" : form.title}” when posting.`}</p>
      </div>

      {stopper && form.title !== "" && <p className="form-error" role="alert">{stopper}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="pe-group">
        {!isNew && (
          <GroupedCard>
            <button type="button" className="grouped-button form-link-destructive" disabled={busy} onClick={() => setAsking(true)}>
              <div className="grouped-row pe-centred"><span className="grouped-row-label">Delete event</span></div>
            </button>
          </GroupedCard>
        )}
        <p className="form-notice">Every rower in your club sees it in Rankings, and on their Feed on the day.</p>
      </div>

      {asking && (
        <SeriesChoice title="Delete this event?" message="Its board goes. The pieces stay on everyone’s profile and Feed."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]} dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </section>
  );
}
