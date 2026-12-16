import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { FormFoot, FormHead, useFormDraft, useWeekLink } from "../calendar/v2/FormPanel";
import { answerCount, coachesNotRowing, loadClubPractices, loadMembers, loadPractice, loadSquads } from "../calendar/calendarService";
import { Segments } from "../calendar/PlanItemForms";
import type { Squad } from "../calendar/calendarTypes";
import { usePlanning } from "../calendar/plan/usePlanning";
import { clubTests, type ClubTestRow } from "../rowers/rowersService";
import { addDays, dayText, parseDay, time } from "../rules/calendarRules";
import type { ClubMember, Practice, WorkoutAudience, WorkoutPiece } from "../rules/calendarTypes";
import { audienceText, pieceDetail, pieceTitle } from "../rules/workoutRules";
import { WEEK_PARAMS } from "../shared/coachFilter";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import {
  DEFAULT_START, ZONES, alreadyAsking, askBlocked, askDraft, autoTitleOf, newState, problem, recipientCount, snapshot, stateFrom, testsFor,
  toDraft, willAsk,
  type EditorState,
} from "./workoutEditorModel";
import { PieceEditor } from "./PieceEditor";
import { loadWorkout, saveErgSession } from "./workoutService";

const AUDIENCES: { value: WorkoutAudience; label: string }[] = [
  { value: "club", label: "Whole club" }, { value: "squads", label: "Squads" }, { value: "rowers", label: "Rowers" },
];

type EditingPiece = { index: number | null; piece: WorkoutPiece | null };

const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** New or Edit land session (NewWorkoutView; decisions 39, 97, 135): the day first; then the pieces, since they decide the
 * reps; Title (written from the pieces until typed), Zone (hidden on a test day), For, Test day and Notes for rowers.
 * Add erg session (Save changes when editing) sits at the foot. Adding puts it in their week with no alert; they're reminded on the day (decision 131).
 * "Ask rowers if they can come" is on for a new one (decision 130): it then has a length, a place and a reminder. */
export function LandSessionEditor({ clubId, client, workoutId, now, inWeek = false }: {
  clubId: string; client?: SupabaseClient; workoutId: string | null; now?: Date;
  /** Opened from the week (decision 136), and back to it once saved or closed. */
  inWeek?: boolean;
}) {
  // The id is a prop: the editor sits under the page's `/workouts/*` route, where the router has no `:id` to read.
  const id = workoutId ?? undefined;
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const weekOf = useWeekLink();
  const isNew = id === undefined;
  // Styled as a dense sub-page.
  const pageClass = "coach-page pe-page d-sub-page";

  const [state, setState] = useState<EditorState | null>(null);
  const [initial, setInitial] = useState("");
  const [squads, setSquads] = useState<Squad[]>([]);
  const [members, setMembers] = useState<ClubMember[]>([]);
  /** Those a session for the club or a squad counts: a coach in no squad isn’t one (decision 129). */
  const [counted, setCounted] = useState<ClubMember[]>([]);
  const [club, setClub] = useState<ClubTestRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retries, setRetries] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  /** The session that asks rowers about this one, how many have answered it, and the others on the chosen day. */
  const planning = usePlanning(client);
  const [asked, setAsked] = useState<Practice | null>(null);
  const [answers, setAnswers] = useState(0);
  /** The zone an existing session was set in. */
  const [zone, setZone] = useState<string | null>(null);
  const [others, setOthers] = useState<{ day: string; practices: Practice[]; failed?: boolean }>({ day: "", practices: [] });
  const [editing, setEditing] = useState<EditingPiece | null>(null);

  const startDay = useMemo(() => (query.get("day") ? parseDay(query.get("day")!) : null) ?? new Date(), [query]);

  // Only the latest load applies; an old one finishing late never replaces the form.
  useEffect(() => {
    let current = true;
    setState(null);
    setLoadError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        // The club's own tests are a nicety: reading them failing must not block the form.
        const [allSquads, rowing, tests, coaches] = await Promise.all([
          loadSquads(db, clubId), loadMembers(db, clubId), clubTests(db, clubId).catch((): ClubTestRow[] => []), coachesNotRowing(db, clubId),
        ]);
        const workout = isNew ? null : await loadWorkout(db, id);
        const practice = workout?.practiceId ? await loadPractice(db, workout.practiceId) : null;
        const answered = practice ? await answerCount(db, practice.id) : 0;
        const loaded = workout ? stateFrom(workout, practice) : newState(startDay);
        if (!current) return;
        setAsked(practice);
        setZone(workout?.timeZone ?? null);
        setAnswers(answered);
        setSquads(allSquads);
        setMembers(rowing);
        setCounted(rowing.filter((m) => !coaches.has(m.id)));
        setClub(tests);
        setState(loaded);
        setInitial(snapshot(loaded));
        was.current = { day: dayText(loaded.day), start: loaded.start };
      } catch (e) {
        if (current) setLoadError(`Couldn’t load this erg session. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, id, retries]);

  // What else asks rowers that day, so they aren't asked twice. A nicety: the form works without it.
  const chosenDay = state ? dayText(state.day) : null;
  useEffect(() => {
    const day = chosenDay ? parseDay(chosenDay) : null;
    if (!day || !chosenDay) return;
    let current = true;
    loadClubPractices(client ?? getSupabase(), clubId, day, addDays(day, 1)).then(
      (practices) => current && setOthers({ day: chosenDay, practices }),
      () => current && setOthers({ day: chosenDay, practices: [], failed: true }),
    );
    return () => {
      current = false;
    };
  }, [client, clubId, chosenDay]);

  const dirty = state !== null && !finished && snapshot(state) !== initial;
  useUnsavedGuard(dirty, inWeek ? WEEK_PARAMS : false);
  const drafted = state && (autoTitleOf(state, testsFor(club, state.testKey)) || "Erg session");
  const was = useRef<{ day: string; start: string | null } | null>(null);
  useFormDraft(state && {
    id: asked?.id ?? id ?? null, day: state.day, start: state.start, title: state.customTitle.trim() || drafted!, look: "erg",
    moved: isNew || (was.current !== null && (was.current.day !== dayText(state.day) || was.current.start !== state.start)),
  });

  // Once saved: back to the week it was opened from; else a new session goes to the list, an edited one back to its page. Waiting for the render that clears `dirty`
  // keeps the leave guard quiet.
  useEffect(() => {
    if (finished && state) navigate(inWeek ? weekOf(state.day) : isNew ? links.workouts : links.ergSession(id!));
  }, [finished, state, inWeek, weekOf, isNew, id, navigate]);

  const heading = isNew ? "New erg session" : "Edit erg session";
  if (!state) {
    return (
      <section className={pageClass}>
        <FormHead title={heading} day={isNew ? startDay : null} />
        {loadError ? (
          <>
            <p className="form-error" role="alert">{loadError}</p>
            <button type="button" className="cal-pill-button" onClick={() => setRetries((n) => n + 1)}>Try again</button>
          </>
        ) : (
          <p className="form-notice" aria-busy="true">Loading…</p>
        )}
      </section>
    );
  }

  const tests = testsFor(club, state.testKey);
  const clock = now ?? new Date();
  const other = others.day === chosenDay ? alreadyAsking(state, others.practices.filter((p) => p.id !== asked?.id)) : null;
  const blocked = askBlocked(state, clock, asked !== null);
  const asks = willAsk(state, clock, asked !== null, other);
  // Once it has started, its answers and register stay.
  const askLocked = asked !== null && asked.startsAt.getTime() <= clock.getTime();
  const stopper = askLocked && !asks ? "It has started, so rowers stay asked: keep its time, and keep it for the club or squads." : problem(state, tests, asks);
  // Set waits for the day's sessions to be known, unless the coach has already chosen whether to ask.
  const checking = state.ask === null && blocked === null && others.day !== chosenDay;
  const unchecked = state.ask === null && blocked === null && others.day === chosenDay && others.failed === true;
  const auto = autoTitleOf(state, tests);
  const count = recipientCount(state, squads, counted);
  const change = (patch: Partial<EditorState>) => setState({ ...state, ...patch });

  if (editing) {
    const { index, piece } = editing;
    return (
      <section className={pageClass}>
        <PieceEditor key={index ?? "new"} original={piece}
          onCancel={() => setEditing(null)}
          onSave={(saved) => {
            change({ pieces: index === null ? [...state.pieces, saved] : state.pieces.map((p, i) => (i === index ? saved : p)) });
            setEditing(null);
          }}
          onRemove={index === null ? null : () => {
            change({ pieces: state.pieces.filter((_, i) => i !== index) });
            setEditing(null);
          }} />
      </section>
    );
  }

  async function save() {
    if (!state || stopper || checking) return;
    setBusy(true);
    setError(null);
    try {
      const db = client ?? getSupabase();
      await saveErgSession(db, isNew ? null : id!, toDraft(state, tests), askDraft(state, asks), zone);
      setFinished(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const squadNames = Object.fromEntries(squads.map((s) => [s.id, s.name]));
  const memberNames = Object.fromEntries(members.map((m) => [m.id, m.displayName]));
  const summary = audienceText({ audience: state.audience, squadIds: state.squadIds, rowerIds: state.rowerIds, testKey: state.isTestDay ? state.testKey : null },
    squadNames, memberNames);

  const askNotes = [
    blocked,
    unchecked ? "Couldn’t check whether another session that day already asks them." : null,
    other && blocked === null ? `Rowers are already asked about ${other.title ?? "a session"} at ${time(other.startsAt)} that day. ${
      asks ? "They’ll be asked about this one as well." : "This goes inside it."}` : null,
    asks ? "They answer in their Calendar, and you get a register. The reminder is 2 hours before." : null,
    asked && asks && answers > 0 && planning && dayText(asked.startsAt) !== chosenDay ? "Rowers are asked again for the new day. Their answers so far are cleared." : null,
    asked && !asks && !askLocked && answers > 0 ? `Saving removes the ${answers} answer${answers === 1 ? "" : "s"} rowers have given. Nobody is told.` : null,
  ].filter((t): t is string => t !== null);

  return (
    <section className={pageClass}>
      <FormHead title={heading} day={state.day} />

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Date">
            <input className="grouped-input num" type="date" aria-label="Date" value={dayText(state.day)}
              onChange={(e) => {
                const day = parseDay(e.target.value);
                if (day) change({ day });
              }} />
          </GroupedRow>
          <GroupedRow label="Time">
            {state.start === null ? (
              <button type="button" className="pe-text-button" onClick={() => change({ start: DEFAULT_START })}>Add</button>
            ) : (
              <>
                <input className="grouped-input num" type="time" aria-label="Time" value={state.start}
                  onChange={(e) => e.target.value && change({ start: e.target.value })} />
                <button type="button" className="pe-icon-button" aria-label="No set time" title="No set time" onClick={() => change({ start: null })}>×</button>
              </>
            )}
          </GroupedRow>
        </GroupedCard>
      </div>

      <section className="pe-group" aria-label="Pieces">
        <h3 className="pe-heading">Pieces</h3>
        <GroupedCard>
          {state.pieces.map((piece, index) => (
            <div key={index} className="pe-plan-row">
              <button type="button" className="pe-plan-open" onClick={() => setEditing({ index, piece })}>
                <span className="num">{pieceTitle(piece)}</span>
                <span className="pe-plan-detail num">{pieceDetail(piece) ?? "Each rower’s own target split"}</span>
              </button>
            </div>
          ))}
          <button type="button" className="pe-add" onClick={() => setEditing({ index: null, piece: null })}>+ Add piece</button>
        </GroupedCard>
        {state.pieces.length === 0 && <p className="form-notice">Each piece is a column on the notepad and the results.</p>}
      </section>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Title">
            <input className="grouped-input" aria-label="Title" placeholder={auto === "" ? "From the pieces" : auto}
              value={state.customTitle} onChange={(e) => change({ customTitle: e.target.value })} />
          </GroupedRow>
          {!state.isTestDay && (
            <GroupedRow label="Zone">
              <select className="grouped-input" aria-label="Zone" value={state.zone} onChange={(e) => change({ zone: e.target.value })}>
                {ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            </GroupedRow>
          )}
          <GroupedRow label="For"><span>{summary}</span></GroupedRow>
          <Segments label="For" value={state.audience} options={AUDIENCES} onChange={(audience) => change({ audience })} />
          {state.audience === "squads" && (
            <div className="pe-chips" role="group" aria-label="Squads">
              {squads.map((s) => (
                <button key={s.id} type="button" className="pe-chip" aria-pressed={state.squadIds.includes(s.id)}
                  onClick={() => change({ squadIds: toggled(state.squadIds, s.id) })}>{s.name}</button>
              ))}
              {squads.length === 0 && <p className="form-notice">Your club has no squads yet. Make them on the Club page.</p>}
            </div>
          )}
          {state.audience === "rowers" && (
            <div className="pe-chips" role="group" aria-label="Rowers">
              {members.map((m) => (
                <button key={m.id} type="button" className="pe-chip" aria-pressed={state.rowerIds.includes(m.id)}
                  onClick={() => change({ rowerIds: toggled(state.rowerIds, m.id) })}>{m.displayName}</button>
              ))}
            </div>
          )}
        </GroupedCard>
        <p className="form-notice num">
          {isNew
            ? `${count} rower${count === 1 ? " gets" : "s get"} it in their week.`
            : asked && asks ? "Rowers are told if the day or time changes." : "Saving changes doesn’t alert anyone."}
        </p>
      </div>

      {(state.audience !== "rowers" || asked !== null) && <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Ask rowers if they can come">
            <input className="pe-toggle" type="checkbox" aria-label="Ask rowers if they can come" checked={asks}
              disabled={blocked !== null || askLocked} aria-describedby="ask-notes" onChange={(e) => change({ ask: e.target.checked })} />
          </GroupedRow>
          {asks && (
            <>
              <GroupedRow label="Lasts">
                <input className="grouped-input num" inputMode="numeric" aria-label="Lasts, in minutes" value={state.minutes}
                  onChange={(e) => change({ minutes: e.target.value })} />
                <span className="pe-unit">min</span>
              </GroupedRow>
              <GroupedRow label="Place">
                <input className="grouped-input" aria-label="Place" placeholder="Erg room" value={state.place}
                  onChange={(e) => change({ place: e.target.value })} />
              </GroupedRow>
              <GroupedRow label="Remind rowers">
                <input className="pe-toggle" type="checkbox" aria-label="Remind rowers" checked={state.remind}
                  onChange={(e) => change({ remind: e.target.checked })} />
              </GroupedRow>
            </>
          )}
        </GroupedCard>
        <div id="ask-notes">{askNotes.map((text) => <p key={text} className="form-notice num">{text}</p>)}</div>
      </div>}

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Test day">
            <input className="pe-toggle" type="checkbox" aria-label="Test day" checked={state.isTestDay}
              onChange={(e) => change({ isTestDay: e.target.checked })} />
          </GroupedRow>
          {state.isTestDay && (
            <GroupedRow label="Test">
              <select className="grouped-input" aria-label="Test" value={state.testKey ?? ""}
                onChange={(e) => change({ testKey: e.target.value === "" ? null : e.target.value })}>
                <option value="">Choose</option>
                {tests.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </GroupedRow>
          )}
          <textarea className="grouped-input wk-notes" aria-label="Notes for rowers" placeholder="Notes for rowers" rows={3}
            value={state.description} onChange={(e) => change({ description: e.target.value })} />
        </GroupedCard>
      </div>

      <FormFoot to={inWeek ? weekOf(startDay) : isNew ? links.workouts : links.ergSession(id!)} action={isNew ? "Add erg session" : "Save changes"}
        disabled={busy || checking || stopper !== null} onAction={() => void save()}>
        {stopper && <p className="form-notice">{stopper}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </FormFoot>
    </section>
  );
}
