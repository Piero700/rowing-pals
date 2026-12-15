import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { dayText, eventDays, parseDay } from "../rules/calendarRules";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { deleteEvent, loadEvent, loadMembers, loadSquads, saveEvent } from "./calendarService";
import { links } from "./calendarLinks";
import type { Squad } from "./calendarTypes";
import {
  EVENT_KIND_LABELS, audienceCount, lastDayOf, newEventState, problem, snapshot, stateFromEvent, titleFor, toDraft, toggleSquad, withMoreThanOneDay,
  type EventKind, type EventState,
} from "./eventEditorModel";
import { eventNotifySummary } from "./notifySummary";
import { SeriesChoice } from "./SeriesChoice";

const KINDS: EventKind[] = ["race", "event"];
const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** New race or event, or Edit (EventEditorView; decision 68): Race or regatta · Other event, Name, Place, First day, More
 * than one day with Last day, Squads (none for the whole club), Ask who can race / come, Note. Editing adds Delete, which
 * asks first. Saving or deleting goes back to the event's day in the Calendar. */
export function EventEditor({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  // This class scopes the dense Calendar look to its editors and pages (decision 125).
  const pageClass = "coach-page pe-page cal-sub-page";
  const { id } = useParams();
  const [query, setQuery] = useSearchParams();
  const navigate = useNavigate();
  const isNew = id === undefined;
  const supabase = () => client ?? getSupabase();

  const [state, setState] = useState<EventState | null>(null);
  const [initial, setInitial] = useState("");
  const [squads, setSquads] = useState<Squad[]>([]);
  const [rowers, setRowers] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [finished, setFinished] = useState(false);
  const [tries, setTries] = useState(0);

  const startKind = query.get("kind");
  const newKind: EventKind = KINDS.includes(startKind as EventKind) ? (startKind as EventKind) : "race";
  const startDay = useMemo(() => (query.get("day") ? parseDay(query.get("day")!) : null) ?? new Date(), [query]);

  useEffect(() => {
    let current = true;
    // Try again on a new one keeps what was typed; only the squads are read again.
    const keepDraft = tries > 0 && id === undefined;
    if (!keepDraft) setState(null);
    setLoadError(null);
    (async () => {
      const db = supabase();
      let loaded: EventState = newEventState(startDay, newKind);
      try {
        const [allSquads, members] = await Promise.all([loadSquads(db, clubId), loadMembers(db, clubId)]);
        if (current) {
          setSquads(allSquads);
          setRowers(members.length);
        }
        if (id !== undefined) {
          loaded = stateFromEvent(await loadEvent(db, id));
          // Opened without ?day=: the Calendar beside the editor moves to this event's month.
          if (current && !query.get("day")) setQuery({ day: dayText(loaded.firstDay) }, { replace: true });
        }
      } catch (e) {
        if (current) setLoadError(`Couldn’t load this. ${message(e)}`.trim());
        // A new one can still be made without the squads; an existing one is never shown as a blank form.
        if (id !== undefined) return;
      }
      if (current && !keepDraft) {
        setState(loaded);
        setInitial(snapshot(loaded));
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, id, tries]);

  const dirty = state !== null && !finished && snapshot(state) !== initial;
  useUnsavedGuard(dirty);

  // Back to the day once saved. Waiting for the render that clears `dirty` keeps the leave guard quiet.
  useEffect(() => {
    if (finished && state) navigate(links.day(state.firstDay));
  }, [finished, state, navigate]);

  const retry = loadError && (
    <div className="pe-retry">
      <p className="form-error" role="alert">{loadError}</p>
      <button type="button" className="pe-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
    </div>
  );

  if (!state) {
    return (
      <section className={pageClass}>
        <h1>{titleFor(isNew, newKind)}</h1>
        {loadError ? retry : <p className="form-notice" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const change = (patch: Partial<EventState>) => setState({ ...state, ...patch });
  const isRace = state.kind === "race";
  const stopper = problem(state);
  const count = audienceCount(state, squads, rowers);
  const noun = isRace ? "race" : "event";

  async function save() {
    if (!state || problem(state)) return;
    setBusy(true);
    setError(null);
    try {
      await saveEvent(supabase(), isNew ? null : id!, toDraft(state));
      setFinished(true);
    } catch (e) {
      setError(`Couldn’t save it. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await deleteEvent(supabase(), id!);
      setFinished(true);
    } catch (e) {
      setError(`Couldn’t delete it. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={pageClass}>
      <div className="pe-head">
        <Link className="pe-back" to={links.day(state.firstDay)} aria-label="Back to the Calendar">‹ Calendar</Link>
        <h1>{titleFor(isNew, state.kind)}</h1>
        <button type="button" className="pe-save" disabled={busy || stopper !== null} onClick={() => void save()}>{isNew ? "Add" : "Save"}</button>
      </div>
      {retry}

      <div className="pe-group">
        <div className="pe-segments" role="radiogroup" aria-label="Kind">
          {KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={state.kind === k} className="pe-segment" onClick={() => change({ kind: k })}>
              {EVENT_KIND_LABELS[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Name">
            <input className="grouped-input" aria-label="Name" placeholder={isRace ? "Norwich Autumn Head" : "Club dinner"} value={state.name}
              onChange={(e) => change({ name: e.target.value })} />
          </GroupedRow>
          <GroupedRow label="Place">
            <input className="grouped-input" aria-label="Place" placeholder="River Wensum, Norwich" value={state.place}
              onChange={(e) => change({ place: e.target.value })} />
          </GroupedRow>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="First day">
            <input className="grouped-input num" type="date" aria-label="First day" value={dayText(state.firstDay)}
              onChange={(e) => {
                const day = parseDay(e.target.value);
                if (day) change({ firstDay: day });
              }} />
          </GroupedRow>
          <GroupedRow label="More than one day">
            <input className="pe-toggle" type="checkbox" aria-label="More than one day" checked={!state.isOneDay}
              onChange={(e) => setState(withMoreThanOneDay(state, e.target.checked))} />
          </GroupedRow>
          {!state.isOneDay && (
            <GroupedRow label="Last day">
              <input className="grouped-input num" type="date" aria-label="Last day" value={dayText(state.lastDay)} min={dayText(state.firstDay)}
                onChange={(e) => {
                  const day = parseDay(e.target.value);
                  if (day) change({ lastDay: day });
                }} />
            </GroupedRow>
          )}
        </GroupedCard>
      </div>

      <div className="pe-group">
        <h2 className="pe-heading">Squads</h2>
        <GroupedCard>
          <div className="pe-chips">
            <button type="button" className="pe-chip" aria-pressed={state.squadIds.length === 0} onClick={() => change({ squadIds: [] })}>Whole club</button>
            {squads.map((s) => (
              <button key={s.id} type="button" className="pe-chip" aria-pressed={state.squadIds.includes(s.id)}
                onClick={() => setState(toggleSquad(state, s.id))}>
                {s.name}
              </button>
            ))}
          </div>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label={isRace ? "Ask who can race" : "Ask who can come"}>
            <input className="pe-toggle" type="checkbox" aria-label={isRace ? "Ask who can race" : "Ask who can come"} checked={state.asksAvailability}
              onChange={(e) => change({ asksAvailability: e.target.checked })} />
          </GroupedRow>
          <div className="ev-note-row">
            <textarea className="grouped-field ev-note" aria-label="Note" placeholder="Note: entries close Mon 26 Oct. Boats leave at 07:30."
              value={state.note} onChange={(e) => change({ note: e.target.value })} />
          </div>
        </GroupedCard>
        <p className="form-notice">Rowers answer in their Calendar. You see the answers on the {noun}.</p>
        {isNew && (
          <p className="form-notice num">
            {eventNotifySummary({
              rowers: count, squadNames: squads.filter((s) => state.squadIds.includes(s.id)).map((s) => s.name),
              day: eventDays({ firstDay: dayText(state.firstDay), lastDay: dayText(lastDayOf(state)) }),
            })}
          </p>
        )}
      </div>

      {stopper && state.name !== "" && <p className="form-error" role="alert">{stopper}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {!isNew && (
        <GroupedCard>
          <button type="button" className="grouped-button form-link-destructive" disabled={busy} onClick={() => setAsking(true)}>
            <div className="grouped-row pe-centred"><span className="grouped-row-label">{isRace ? "Delete race" : "Delete event"}</span></div>
          </button>
        </GroupedCard>
      )}

      {asking && (
        <SeriesChoice title={`Delete ${state.name === "" ? "this" : state.name}?`} message="It comes off everyone’s calendar, with every answer to it."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </section>
  );
}
