import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { dayText, eventDays, parseDay } from "../rules/calendarRules";
import { WEEK_PARAMS } from "../shared/coachFilter";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { deleteEvent, loadEvent, loadRowers, loadSquads, saveEvent } from "./calendarService";
import { CalIcon } from "./CalIcons";
import { FormFoot, FormHead, useFormDraft, useWeekLink } from "./v2/FormPanel";
import type { Squad } from "./calendarTypes";
import {
  EVENT_KIND_LABELS, audienceCount, lastDayOf, newEventState, problem, raceMetaChanged, raceMetaOf, snapshot, stateFromEvent, titleFor, toDraft, toggleSquad,
  withMoreThanOneDay, type EventKind, type EventState, type RaceMeta,
} from "./eventEditorModel";
import { loadRaceMeta, raceMetaAvailable, setRaceEntriesMeta } from "../races/raceService";
import { announce } from "../shared/announce";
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
  const weekOf = useWeekLink();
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
  // A race's entries close and fee per seat (decision 137): as loaded, and whether the database has them yet.
  const [raceMeta, setRaceMeta] = useState<RaceMeta | null>(null);
  const [metaOn, setMetaOn] = useState(false);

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
        const [allSquads, members] = await Promise.all([loadSquads(db, clubId), loadRowers(db, clubId)]);
        if (current) {
          setSquads(allSquads);
          setRowers(members.length);
        }
        if (id !== undefined) {
          const [event, meta] = await Promise.all([loadEvent(db, id), loadRaceMeta(db, id)]);
          loaded = stateFromEvent(event, meta);
          if (current) {
            setRaceMeta(meta);
            setMetaOn(meta !== null);
          }
          // Opened without ?day=: the Calendar beside the editor moves to this event's month.
          const first = loaded.firstDay;
          if (current && !query.get("day")) setQuery((q) => {
            q.set("day", dayText(first));
            return q;
          }, { replace: true });
        } else {
          const on = await raceMetaAvailable(db);
          if (current) setMetaOn(on);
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
  useUnsavedGuard(dirty, WEEK_PARAMS);
  useFormDraft(state && {
    id: id ?? null, day: state.firstDay, start: null, look: state.kind, moved: isNew || snapshot(state) !== initial,
    title: state.name.trim() !== "" ? state.name : state.kind === "race" ? "Race" : "Event",
  });

  // Back to the day once saved. Waiting for the render that clears `dirty` keeps the leave guard quiet.
  useEffect(() => {
    if (finished && state) navigate(weekOf(state.firstDay));
  }, [finished, state, navigate, weekOf]);

  const retry = loadError && (
    <div className="pe-retry">
      <p className="form-error" role="alert">{loadError}</p>
      <button type="button" className="pe-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
    </div>
  );

  if (!state) {
    return (
      <section className={pageClass}>
        <FormHead title={titleFor(isNew, newKind)} day={isNew ? startDay : null} />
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
      const savedId = await saveEvent(supabase(), isNew ? null : id!, toDraft(state));
      if (metaOn && savedId && raceMetaChanged(state, isNew ? null : raceMeta)) {
        const meta = raceMetaOf(state);
        try {
          await setRaceEntriesMeta(supabase(), savedId, meta.entriesCloseOn, meta.entryFeePence);
        } catch (e) {
          // An edit stays open to try again; a new race is made, and its Entries tab can set them.
          if (!isNew) throw new Error(`The race is saved, but not its entries close day and fee per seat. ${message(e)}`.trim());
          announce(`Race added, but its entries close day and fee per seat weren’t saved. Set them on its Entries tab.`);
        }
      }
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
      <FormHead title={titleFor(isNew, state.kind)} day={state.firstDay} />
      {retry}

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

      {isRace && metaOn && (
        <div className="pe-group">
          <GroupedCard>
            <GroupedRow label="Entries close">
              <input className="grouped-input num" type="date" aria-label="Entries close" max={dayText(lastDayOf(state))}
                value={state.entriesCloseOn ? dayText(state.entriesCloseOn) : ""} onChange={(e) => change({ entriesCloseOn: parseDay(e.target.value) })} />
            </GroupedRow>
            <GroupedRow label="Fee per seat">
              <input className="grouped-input num" inputMode="decimal" aria-label="Fee per seat" placeholder="£12" value={state.entryFee}
                onChange={(e) => change({ entryFee: e.target.value })} />
            </GroupedRow>
          </GroupedCard>
          <p className="form-notice">On the race’s Entries tab, and in Needs doing two weeks before entries close.</p>
        </div>
      )}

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
      </div>

      {!isNew && (
        <div className="to">
          <button type="button" className="to-button" disabled={busy} onClick={() => setAsking(true)}><CalIcon name="trash" />{isRace ? "Delete race" : "Delete event"}</button>
        </div>
      )}

      <FormFoot to={weekOf(startDay)} action={isNew ? `Add ${noun}` : "Save changes"} disabled={busy || stopper !== null} onAction={() => void save()}
        summary={isNew ? eventNotifySummary({
          rowers: count, squadNames: squads.filter((s) => state.squadIds.includes(s.id)).map((s) => s.name),
          day: eventDays({ firstDay: dayText(state.firstDay), lastDay: dayText(lastDayOf(state)) }),
        }) : null}>
        {stopper && state.name !== "" && <p className="form-error" role="alert">{stopper}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </FormFoot>

      {asking && (
        <SeriesChoice title={`Delete ${state.name === "" ? "this" : state.name}?`} message="It comes off everyone’s calendar, with every answer to it."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </section>
  );
}
