import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { isOffline } from "../../week/saveErrorMessage";
import { dayText, parseDay } from "../rules/calendarRules";
import { kindHasPlan, type PracticeKind } from "../rules/calendarTypes";
import { announce } from "../shared/announce";
import { WEEK_PARAMS } from "../shared/coachFilter";
import { countText } from "../shared/display";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { FormFoot, FormHead, useFormDraft, useWeekLink } from "./v2/FormPanel";
import { lookOf } from "./v2/weekAgenda";
import {
  PlanNotSavedError, cancelPractice, lastInSeries, loadPractice, loadRowers, loadSquads, saveOuting, saveOutingSeries, savePracticeWithPlan, setPracticePlan,
  watersOf,
} from "./calendarService";
import { CalIcon } from "./CalIcons";
import { links } from "./calendarLinks";
import type { Squad } from "./calendarTypes";
import { repeatSession } from "./plan/planService";
import { usePlanning } from "./plan/usePlanning";
import { PlanEditor } from "./PlanEditor";
import { Segments } from "./PlanItemForms";
import {
  GYM_KINDS, KIND_WORDS, audienceCount, endRange, newState, outingChanges, problem, repeatDayText, seriesNote, snapshot, stateFrom, titles, toDraft, withKind,
  withStart, withoutRepeat, wordsFor,
  type EditorState,
} from "./practiceEditorModel";
import { changeNotifySummary, practiceNotifySummary, seriesDates } from "./notifySummary";
import { SeriesChoice } from "./SeriesChoice";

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
 * has a plan; an outing (`?kind=outing`, decision 130) has where to meet and the plan for the water. Editing one in a
 * series asks whether the change is for this one or the rest of the series; Cancel session and Cancel the whole
 * series sit at the bottom, above Close and the one filled button (decision 136). */
export function PracticeEditor({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  const { id } = useParams();
  const [query, setQuery] = useSearchParams();
  const fromSession = id !== undefined && query.get("back") === "session";
  const navigate = useNavigate();
  const weekOf = useWeekLink();
  const isNew = id === undefined;
  const supabase = () => client ?? getSupabase();
  // This class scopes the dense Calendar look to its editors (decision 125).
  const pageClass = "coach-page pe-page cal-sub-page";

  const [state, setState] = useState<EditorState | null>(null);
  const [initial, setInitial] = useState<EditorState | null>(null);
  /** How many lots of boats are planned for it. */
  const [waters, setWaters] = useState(0);
  /** Cancelled here, so its own page is not somewhere to go back to. */
  const [gone, setGone] = useState(false);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [rowers, setRowers] = useState(0);
  const [inSeries, setInSeries] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  /** An erg session has no series. */
  const [isErg, setIsErg] = useState(false);
  const planning = usePlanning(client);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planFailure, setPlanFailure] = useState<PlanFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<"save" | "one" | "series" | null>(null);
  const [finished, setFinished] = useState(false);

  const startKind = query.get("kind");
  const isNewOuting = startKind === "outing";
  const newKind: PracticeKind = KINDS.includes(startKind as PracticeKind) ? (startKind as PracticeKind) : "practice";
  const startDay = useMemo(() => (query.get("day") ? parseDay(query.get("day")!) : null) ?? new Date(), [query]);

  useEffect(() => {
    let current = true;
    setState(null);
    setLoadError(null);
    (async () => {
      const db = supabase();
      let loaded: EditorState = newState(startDay, newKind, isNewOuting);
      try {
        const [allSquads, members] = await Promise.all([loadSquads(db, clubId), loadRowers(db, clubId)]);
        if (current) {
          setSquads(allSquads);
          setRowers(members.length);
        }
        if (id !== undefined) {
          const practice = await loadPractice(db, id);
          // A series' Until is its last practice; not finding it only leaves Every week off, as on the iPhone.
          const last = practice.seriesId ? await lastInSeries(db, practice.seriesId).catch(() => null) : null;
          const planned = practice.kind === "practice" ? await watersOf(db, id) : [];
          loaded = stateFrom(practice, last, planned);
          // Opened without ?day=: the Calendar beside the editor moves to this practice's month.
          if (current && !query.get("day")) setQuery((q) => {
            q.set("day", dayText(loaded.day));
            return q;
          }, { replace: true });
          if (current) {
            setInSeries(practice.seriesId !== null);
            setCancelled(practice.cancelled);
            setIsErg(lookOf(practice) === "erg");
            setWaters(planned.length);
          }
        }
      } catch (e) {
        if (current) setLoadError(`Couldn’t load this session. ${e instanceof Error ? e.message : ""}`.trim());
        // A new practice can still be made without the squads; an existing one is never shown as a blank form.
        if (id !== undefined) return;
      }
      if (current) {
        setState(loaded);
        setInitial(loaded);
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, id]);

  const dirty = state !== null && !finished && initial !== null && snapshot(state) !== snapshot(initial);
  useUnsavedGuard(dirty, WEEK_PARAMS);
  useFormDraft(state && {
    id: id ?? null, day: state.day, start: state.start, title: state.title.trim() === "" ? wordsFor(state).defaultTitle : state.title,
    look: lookOf({ kind: state.kind, title: state.title, activity: state.outing ? "water" : isErg ? "erg" : null }),
    moved: initial === null || isNew || dayText(state.day) !== dayText(initial.day) || state.start !== initial.start,
  });

  // Once saved the form goes, back to the week it was opened from. Waiting for the render that clears `dirty` keeps the
  // leave guard quiet.
  useEffect(() => {
    if (!finished || !state) return;
    if (fromSession && !gone) navigate(links.session(id));
    else navigate(weekOf(state.day));
  }, [finished, state, navigate, weekOf, fromSession, gone, id]);

  if (!state) {
    return (
      <section className={pageClass}>
        <FormHead title={isNew ? wordsFor(newState(startDay, newKind, isNewOuting)).newTitle : KIND_WORDS.practice.editTitle} day={isNew ? startDay : null} />
        {loadError ? <p className="form-error" role="alert">{loadError}</p> : <p className="form-notice" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const change = (patch: Partial<EditorState>) => setState({ ...state, ...patch });
  const words = wordsFor(state);
  const isGym = kindHasPlan(state.kind);
  const hasErgPieces = state.plan.some((e) => e.item.type === "erg");
  const changed = !isNew && initial ? outingChanges(state, initial) : null;
  // Every week can be turned on for one that isn't in a series yet (decision 133).
  const canRepeat = isNew || (planning && !inSeries && !cancelled && !isErg);
  const startsRepeating = !isNew && canRepeat && state.repeats;
  const otherwiseChanged = !isNew && initial !== null && snapshot(withoutRepeat(state)) !== snapshot(withoutRepeat(initial));
  const newDay = !isNew && initial !== null && dayText(state.day) !== dayText(initial.day);
  const stopper = problem(state, isNew, startsRepeating);
  const range = endRange(state);
  const count = audienceCount(state, squads, rowers);
  const squadNames = squads.filter((q) => state.squadIds.includes(q.id)).map((q) => q.name);
  // How many practices a change or cancel reaches: this one, or this day to the series' last.
  const restCount = state.repeats ? seriesDates(state.day, state.repeatUntil).length : 1;
  const changeSummary = (action: "change" | "cancel", practices: number) =>
    // A cancel always notifies (cancel_practice has no reminder switch); a change follows Remind rowers.
    changeNotifySummary({ action, practices, rowers: count, remind: action === "cancel" || state.remind });
  const summary = practiceNotifySummary({
    rowers: count, squadNames, day: state.day, start: state.start,
    repeats: (isNew || startsRepeating) && state.repeats, repeatUntil: state.repeats ? state.repeatUntil : null,
  });

  /** The weeks after a session that now repeats, once it is saved itself; false when they couldn't be made. */
  async function makeWeeks(): Promise<boolean> {
    if (!state || !startsRepeating) return true;
    try {
      announce(`${countText(await repeatSession(supabase(), id!, state.repeatUntil), "more session")} added.`);
      return true;
    } catch (e) {
      // Saving again then only makes the weeks.
      setInitial({ ...withoutRepeat(state), repeatUntil: initial!.repeatUntil });
      setError(isOffline(e) ? "Couldn’t reach Rowing Pals, so the weeks after it may have been made. Check the calendar before saving again."
        : `${otherwiseChanged ? "The session is saved, but the" : "The"} weeks after it weren’t made. ${e instanceof Error ? e.message : ""}`.trim());
      return false;
    }
  }

  async function save(restOfSeries: boolean) {
    if (!state) return;
    setAsking(null);
    setBusy(true);
    setError(null);
    try {
      if (startsRepeating && !otherwiseChanged) {
        // Only Every week was turned on: the session itself isn't saved again, so nobody is told it changed.
      } else if (!isNew && restOfSeries && changed) {
        await saveOutingSeries(supabase(), id!, toDraft(state, false), initial!.title, changed);
      } else if (state.outing && (isNew || changed)) {
        await saveOuting(supabase(), isNew ? null : id!, restOfSeries, toDraft(state, isNew), state.outing);
      } else {
        await savePracticeWithPlan(supabase(), isNew ? null : id!, restOfSeries, toDraft(state, isNew), state.plan.map((e) => e.item),
          state.kind === "mixed" ? state.rounds : 1);
      }
      if (await makeWeeks()) setFinished(true);
    } catch (e) {
      if (e instanceof PlanNotSavedError) {
        setPlanFailure({ practiceId: e.practiceId, restOfSeries: isNew ? true : restOfSeries, message: e.message });
      } else {
        setError(`Couldn’t save the session. ${e instanceof Error ? e.message : ""}`.trim());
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
      if (await makeWeeks()) setFinished(true);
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
      setGone(true);
      setFinished(true);
    } catch (e) {
      setError(`Couldn’t cancel the session. ${e instanceof Error ? e.message : ""}`.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={pageClass}>
      <FormHead title={isNew ? words.newTitle : words.editTitle} day={state.day} />
      {loadError && <p className="form-error" role="alert">{loadError}</p>}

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
          {(canRepeat || inSeries) && (
            <GroupedRow label="Every week">
              <span>{repeatDayText(state.day)}</span>
              {/* A series keeps its weeks; to end it early, cancel the rest of the series. */}
              <input className="pe-toggle" type="checkbox" aria-label="Every week" checked={state.repeats} disabled={!canRepeat}
                onChange={(e) => change({ repeats: e.target.checked })} />
            </GroupedRow>
          )}
          {(canRepeat || inSeries) && state.repeats && (
            <GroupedRow label="Until">
              <input className="grouped-input num" type="date" aria-label="Until" value={dayText(state.repeatUntil)} min={dayText(state.day)}
                disabled={!canRepeat} onChange={(e) => {
                  const day = parseDay(e.target.value);
                  if (day) change({ repeatUntil: day });
                }} />
            </GroupedRow>
          )}
        </GroupedCard>
        {startsRepeating && <p className="form-notice">The weeks after it get the same plan. Boats and answers aren’t copied.</p>}
        {newDay && planning && <p className="form-notice">Rowers are asked again for the new day. Their answers so far are cleared.</p>}
        {inSeries && (
          <p className="form-notice">
            When you save, choose this session only or the rest of the series. The day can only change for one session at a time.
          </p>
        )}
      </div>

      {isGym && (
        <div className="pe-group">
          <Segments label="Kind of gym session" value={state.kind} options={GYM_KINDS}
            // Weights has no erg pieces, so a plan with some stays Circuits until they are taken out.
            disabled={hasErgPieces ? ["weights"] : []} onChange={(kind) => setState(withKind(state, kind))} />
          {hasErgPieces && <p className="form-notice">Take the erg pieces out of the plan to make it Weights.</p>}
        </div>
      )}
      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="What">
            <input className="grouped-input" aria-label="What" maxLength={80} value={state.title}
              placeholder={state.outing ? "Outing" : isGym ? words.defaultTitle : "Water, Erg, Circuits…"}
              onChange={(e) => change({ title: e.target.value })} />
          </GroupedRow>
          {!isGym && !state.outing && (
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
          {state.outing && (
            <GroupedRow label="Meet at">
              <input className="grouped-input" aria-label="Meet at" placeholder="Boat bay doors, 06:15" maxLength={80} value={state.outing.meetAt}
                onChange={(e) => change({ outing: { ...state.outing!, meetAt: e.target.value } })} />
            </GroupedRow>
          )}
        </GroupedCard>
      </div>

      {state.outing && (
        <div className="pe-group">
          <h2 className="pe-heading">The plan</h2>
          <GroupedCard>
            <div className="ev-note-row">
              <textarea className="grouped-field ev-note" aria-label="The plan" placeholder="Pieces, rates, where to turn…" value={state.outing.plan}
                onChange={(e) => change({ outing: { ...state.outing!, plan: e.target.value } })} />
            </div>
          </GroupedCard>
          {isNew && <p className="form-notice">Once it’s added, click it in the week to crew the boats.</p>}
        </div>
      )}

      </fieldset>

      {isGym && (
        <PlanEditor kind={state.kind} plan={state.plan} rounds={state.rounds}
          onPlan={(plan) => change({ plan })} onRounds={(rounds) => change({ rounds })} />
      )}

      <fieldset className="pe-fieldset" disabled={planFailure !== null}>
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
            ? `For ${count} rower${count === 1 ? "" : "s"}. It goes in their week. Changing or cancelling it alerts them.`
            : startsRepeating && !otherwiseChanged ? "Adding the weeks after it doesn’t notify anyone."
            : "Everyone it’s for is notified when you save or cancel it."}
        </p>
      </div>

      </fieldset>

      {planFailure && (
        <div className="pe-retry" role="alert">
          <div>
            <p className="form-error">The session is saved but its plan isn’t. Try again.</p>
            <p className="form-notice">{planFailure.message}</p>
          </div>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy} onClick={() => void retryPlan()}>Try again</button>
        </div>
      )}

      {!isNew && !cancelled && (
        <div className="to">
          <button type="button" className="to-button" disabled={busy} onClick={() => setAsking("one")}><CalIcon name="block" />Cancel session</button>
          {inSeries && (
            <button type="button" className="to-button" disabled={busy} onClick={() => setAsking("series")}><CalIcon name="block" />Cancel the whole series</button>
          )}
        </div>
      )}

      <FormFoot to={fromSession ? links.session(id) : weekOf(startDay)} action={isNew ? `Add ${words.newTitle.replace("New ", "")}` : "Save changes"}
        disabled={busy || stopper !== null || planFailure !== null} summary={summary}
        onAction={() => (inSeries ? setAsking("save") : void save(false))}>
        {stopper && <p className="form-error" role="alert">{stopper}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </FormFoot>

      {asking === "save" && (
        <SeriesChoice title="Save the change for" message={seriesNote(changed)}
          choices={[
            { label: "This session only", summary: changeSummary("change", 1), onChoose: () => void save(false) },
            { label: "This and the rest of the series", summary: changeSummary("change", restCount), onChoose: () => void save(true) },
          ]}
          dismissLabel="Cancel" onDismiss={() => setAsking(null)} />
      )}
      {(asking === "one" || asking === "series") && (
        <SeriesChoice
          title={asking === "series" ? "Cancel the whole series?" : "Cancel this session?"}
          message={[
            asking === "series"
              ? "This session and every later one in the series come off the calendar. Everyone they’re for is notified."
              : "It comes off the calendar. Everyone it’s for is notified.",
            waters > 0 ? "The boats planned for it go too. Saved boats stay." : null,
          ].filter(Boolean).join(" ")}
          choices={[{ label: asking === "series" ? "Cancel series" : "Cancel session", destructive: true, summary: changeSummary("cancel", asking === "series" ? restCount : 1), onChoose: () => void cancel(asking === "series") }]}
          dismissLabel="Keep it" onDismiss={() => setAsking(null)} />
      )}
    </section>
  );
}
