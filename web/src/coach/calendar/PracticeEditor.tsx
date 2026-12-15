import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { dayText, parseDay } from "../rules/calendarRules";
import { kindHasPlan, type PracticeKind } from "../rules/calendarTypes";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import {
  PlanNotSavedError, cancelPractice, lastInSeries, loadMembers, loadPractice, loadSquads, savePracticeWithPlan, setPracticePlan,
} from "./calendarService";
import { links } from "./calendarLinks";
import type { Squad } from "./calendarTypes";
import { PlanEditor } from "./PlanEditor";
import {
  KIND_WORDS, audienceCount, endRange, newState, problem, repeatDayText, snapshot, stateFrom, titles, toDraft, withStart,
  type EditorState,
} from "./practiceEditorModel";
import { SaveArea } from "./NotifySummaryCard";
import { changeNotifySummary, practiceNotifySummary, seriesDates } from "./notifySummary";
import { SeriesChoice } from "./SeriesChoice";
import { useVersion } from "../version/VersionContext";

const KINDS: PracticeKind[] = ["practice", "weights", "mixed"];

/** The plan saved after the practice failed: the practice exists, so only the plan is tried again. */
interface PlanFailure {
  practiceId: string;
  /** Whether the plan was for the rest of the series too. */
  restOfSeries: boolean;
  message: string;
}

/** New practice or Edit practice (PracticeEditorView; decisions 39, 68, 116): what it is, the day, start and end, the
 * place, the squads it's for, every week until a day, and the reminder rowers can turn off. A weights or mixed session
 * has a plan. Editing a practice in a series asks whether the change is for this one or the rest of the series; Cancel
 * this practice and Cancel the whole series sit at the bottom. */
export function PracticeEditor({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  const { id } = useParams();
  const [query, setQuery] = useSearchParams();
  const navigate = useNavigate();
  const isNew = id === undefined;
  const supabase = () => client ?? getSupabase();
  const isNewVersion = useVersion().version === "new";
  // The New version scopes the dense Calendar look to its editors by this class (decision 125).
  const pageClass = isNewVersion ? "coach-page pe-page cal-sub-page" : "coach-page pe-page";

  const [state, setState] = useState<EditorState | null>(null);
  const [initial, setInitial] = useState("");
  const [squads, setSquads] = useState<Squad[]>([]);
  const [rowers, setRowers] = useState(0);
  const [inSeries, setInSeries] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planFailure, setPlanFailure] = useState<PlanFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<"save" | "one" | "series" | null>(null);
  const [finished, setFinished] = useState(false);

  const startKind = query.get("kind");
  const newKind: PracticeKind = KINDS.includes(startKind as PracticeKind) ? (startKind as PracticeKind) : "practice";
  const startDay = useMemo(() => (query.get("day") ? parseDay(query.get("day")!) : null) ?? new Date(), [query]);

  useEffect(() => {
    let current = true;
    setState(null);
    setLoadError(null);
    (async () => {
      const db = supabase();
      let loaded: EditorState = newState(startDay, newKind);
      try {
        const [allSquads, members] = await Promise.all([loadSquads(db, clubId), loadMembers(db, clubId)]);
        if (current) {
          setSquads(allSquads);
          setRowers(members.length);
        }
        if (id !== undefined) {
          const practice = await loadPractice(db, id);
          // A series' Until is its last practice; not finding it only leaves Every week off, as on the iPhone.
          const last = practice.seriesId ? await lastInSeries(db, practice.seriesId).catch(() => null) : null;
          loaded = stateFrom(practice, last);
          // Opened without ?day=: the Calendar beside the editor moves to this practice's month.
          if (current && !query.get("day")) setQuery({ day: dayText(loaded.day) }, { replace: true });
          if (current) {
            setInSeries(practice.seriesId !== null);
            setCancelled(practice.cancelled);
          }
        }
      } catch (e) {
        if (current) setLoadError(`Couldn’t load this practice. ${e instanceof Error ? e.message : ""}`.trim());
        // A new practice can still be made without the squads; an existing one is never shown as a blank form.
        if (id !== undefined) return;
      }
      if (current) {
        setState(loaded);
        setInitial(snapshot(loaded));
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, id]);

  const dirty = state !== null && !finished && snapshot(state) !== initial;
  useUnsavedGuard(dirty);

  // Back to the day once saved. Waiting for the render that clears `dirty` keeps the leave guard quiet.
  useEffect(() => {
    if (finished && state) navigate(links.day(state.day));
  }, [finished, state, navigate]);

  if (!state) {
    return (
      <section className={pageClass}>
        <h1>{isNew ? KIND_WORDS[newKind].newTitle : KIND_WORDS.practice.editTitle}</h1>
        {loadError ? <p className="form-error" role="alert">{loadError}</p> : <p className="form-notice" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const change = (patch: Partial<EditorState>) => setState({ ...state, ...patch });
  const words = KIND_WORDS[state.kind];
  const stopper = problem(state, isNew);
  const range = endRange(state);
  const count = audienceCount(state, squads, rowers);
  const squadNames = squads.filter((q) => state.squadIds.includes(q.id)).map((q) => q.name);
  // How many practices a change or cancel reaches: this one, or this day to the series' last.
  const restCount = state.repeats ? seriesDates(state.day, state.repeatUntil).length : 1;
  const changeSummary = (action: "change" | "cancel", practices: number) =>
    // A cancel always notifies (cancel_practice has no reminder switch); a change follows Remind rowers.
    isNewVersion ? changeNotifySummary({ action, practices, rowers: count, remind: action === "cancel" || state.remind }) : undefined;
  const summary = practiceNotifySummary({
    remind: state.remind, rowers: count, squadNames, day: state.day, start: state.start,
    repeats: isNew && state.repeats, repeatUntil: state.repeats ? state.repeatUntil : null,
  });

  async function save(restOfSeries: boolean) {
    if (!state) return;
    setAsking(null);
    setBusy(true);
    setError(null);
    try {
      await savePracticeWithPlan(supabase(), isNew ? null : id!, restOfSeries, toDraft(state, isNew), state.plan.map((e) => e.item),
        state.kind === "mixed" ? state.rounds : 1);
      setFinished(true);
    } catch (e) {
      if (e instanceof PlanNotSavedError) {
        setPlanFailure({ practiceId: e.practiceId, restOfSeries: isNew ? true : restOfSeries, message: e.message });
      } else {
        setError(`Couldn’t save the practice. ${e instanceof Error ? e.message : ""}`.trim());
      }
    } finally {
      setBusy(false);
    }
  }

  async function retryPlan() {
    if (!state || !planFailure) return;
    setBusy(true);
    try {
      await setPracticePlan(supabase(), planFailure.practiceId, planFailure.restOfSeries, state.kind, state.plan.map((e) => e.item),
        state.kind === "mixed" ? state.rounds : 1);
      setPlanFailure(null);
      setFinished(true);
    } catch (e) {
      setPlanFailure({ ...planFailure, message: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(restOfSeries: boolean) {
    setAsking(null);
    setBusy(true);
    setError(null);
    try {
      await cancelPractice(supabase(), id!, restOfSeries);
      setFinished(true);
    } catch (e) {
      setError(`Couldn’t cancel the practice. ${e instanceof Error ? e.message : ""}`.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={pageClass}>
      <div className="pe-head">
        <Link className="pe-back" to={links.day(state.day)} aria-label="Back to the Calendar">‹ Calendar</Link>
        <h1>{isNew ? words.newTitle : words.editTitle}</h1>
        <SaveArea summary={summary}>
          <button type="button" className="pe-save" disabled={busy || stopper !== null || planFailure !== null}
            onClick={() => (inSeries ? setAsking("save") : void save(false))}>Save</button>
        </SaveArea>
      </div>
      {loadError && <p className="form-error" role="alert">{loadError}</p>}

      <fieldset className="pe-fieldset" disabled={planFailure !== null}>
      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="What">
            <input className="grouped-input" aria-label="What" placeholder="Water, Erg, Circuits…" value={state.title}
              onChange={(e) => change({ title: e.target.value })} />
          </GroupedRow>
          {!kindHasPlan(state.kind) && (
            <div className="pe-chips">
              {titles.map((t) => (
                <button key={t} type="button" className="pe-chip" aria-pressed={state.title === t} onClick={() => change({ title: t })}>{t}</button>
              ))}
            </div>
          )}
          <GroupedRow label="Place">
            <input className="grouped-input" aria-label="Place" placeholder="UEA boathouse" value={state.place}
              onChange={(e) => change({ place: e.target.value })} />
          </GroupedRow>
        </GroupedCard>
      </div>

      </fieldset>

      {kindHasPlan(state.kind) && (
        <PlanEditor kind={state.kind} plan={state.plan} rounds={state.rounds}
          onPlan={(plan) => change({ plan })} onRounds={(rounds) => change({ rounds })} />
      )}

      <fieldset className="pe-fieldset" disabled={planFailure !== null}>
      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Date">
            <input className="grouped-input num" type="date" aria-label="Date" value={dayText(state.day)} disabled={inSeries}
              onChange={(e) => {
                const day = parseDay(e.target.value);
                if (day) change({ day });
              }} />
          </GroupedRow>
          <GroupedRow label="Starts">
            <input className="grouped-input num" type="time" aria-label="Starts" value={state.start}
              onChange={(e) => e.target.value && setState(withStart(state, e.target.value))} />
          </GroupedRow>
          <GroupedRow label="Ends">
            <input className="grouped-input num" type="time" aria-label="Ends" value={state.end} min={range.min} max={range.max}
              onChange={(e) => e.target.value && change({ end: e.target.value })} />
          </GroupedRow>
          {(isNew || inSeries) && (
            <GroupedRow label="Every week">
              <span>{repeatDayText(state.day)}</span>
              {/* A series keeps its weeks; to end it early, cancel the rest of the series. */}
              <input className="pe-toggle" type="checkbox" aria-label="Every week" checked={state.repeats} disabled={!isNew}
                onChange={(e) => change({ repeats: e.target.checked })} />
            </GroupedRow>
          )}
          {(isNew || inSeries) && state.repeats && (
            <GroupedRow label="Until">
              <input className="grouped-input num" type="date" aria-label="Until" value={dayText(state.repeatUntil)} min={dayText(state.day)}
                disabled={!isNew} onChange={(e) => {
                  const day = parseDay(e.target.value);
                  if (day) change({ repeatUntil: day });
                }} />
            </GroupedRow>
          )}
        </GroupedCard>
        {inSeries && (
          <p className="form-notice">
            When you save, choose this practice only or the rest of the series. The day can only change for one practice at a time.
          </p>
        )}
      </div>

      <div className="pe-group">
        <h2 className="pe-heading">Squads</h2>
        <GroupedCard>
          <div className="pe-chips">
            <button type="button" className="pe-chip" aria-pressed={state.squadIds.length === 0} onClick={() => change({ squadIds: [] })}>Whole club</button>
            {squads.map((s) => (
              <button key={s.id} type="button" className="pe-chip" aria-pressed={state.squadIds.includes(s.id)}
                onClick={() => change({ squadIds: state.squadIds.includes(s.id) ? state.squadIds.filter((x) => x !== s.id) : [...state.squadIds, s.id] })}>
                {s.name}
              </button>
            ))}
          </div>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Remind rowers">
            <input className="pe-toggle" type="checkbox" aria-label="Remind rowers" checked={state.remind}
              onChange={(e) => change({ remind: e.target.checked })} />
          </GroupedRow>
        </GroupedCard>
        <p className="form-notice">2 hours before. Rowers can turn this off in Settings.</p>
        <p className="form-notice num">
          {isNew
            ? `${count} rower${count === 1 ? " is" : "s are"} notified. Editing or cancelling this practice or its series notifies them again.`
            : "Everyone it’s for is notified when you save or cancel it."}
        </p>
      </div>

      </fieldset>

      {stopper && <p className="form-error" role="alert">{stopper}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {planFailure && (
        <div className="pe-retry" role="alert">
          <div>
            <p className="form-error">The practice is saved but its plan isn't. Try again.</p>
            <p className="form-notice">{planFailure.message}</p>
          </div>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy} onClick={() => void retryPlan()}>Retry</button>
        </div>
      )}

      {!isNew && !cancelled && (
        <GroupedCard>
          <button type="button" className="grouped-button form-link-destructive" disabled={busy} onClick={() => setAsking("one")}>
            <div className="grouped-row pe-centred"><span className="grouped-row-label">Cancel this practice</span></div>
          </button>
          {inSeries && (
            <button type="button" className="grouped-button form-link-destructive" disabled={busy} onClick={() => setAsking("series")}>
              <div className="grouped-row pe-centred"><span className="grouped-row-label">Cancel the whole series</span></div>
            </button>
          )}
        </GroupedCard>
      )}

      {asking === "save" && (
        <SeriesChoice title="Save the change for" message="Each practice in the series keeps its own day."
          choices={[
            { label: "This practice only", summary: changeSummary("change", 1), onChoose: () => void save(false) },
            { label: "This and the rest of the series", summary: changeSummary("change", restCount), onChoose: () => void save(true) },
          ]}
          dismissLabel="Cancel" onDismiss={() => setAsking(null)} />
      )}
      {(asking === "one" || asking === "series") && (
        <SeriesChoice
          title={asking === "series" ? "Cancel the whole series?" : "Cancel this practice?"}
          message={asking === "series"
            ? "This practice and every later one in the series come off the calendar. Everyone they’re for is notified."
            : "It comes off the calendar. Everyone it’s for is notified."}
          choices={[{ label: asking === "series" ? "Cancel series" : "Cancel practice", destructive: true, summary: changeSummary("cancel", asking === "series" ? restCount : 1), onChoose: () => void cancel(asking === "series") }]}
          dismissLabel="Keep it" onDismiss={() => setAsking(null)} />
      )}
    </section>
  );
}
