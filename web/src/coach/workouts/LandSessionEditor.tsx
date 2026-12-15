import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { loadMembers, loadSquads } from "../calendar/calendarService";
import { Segments } from "../calendar/PlanItemForms";
import type { Squad } from "../calendar/calendarTypes";
import { clubTests, type ClubTestRow } from "../rowers/rowersService";
import { dayText, parseDay } from "../rules/calendarRules";
import type { ClubMember, WorkoutAudience, WorkoutPiece } from "../rules/calendarTypes";
import { audienceText, pieceDetail, pieceTitle } from "../rules/workoutRules";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { useVersion } from "../version/VersionContext";
import {
  DEFAULT_START, ZONES, autoTitleOf, newState, problem, recipientCount, snapshot, stateFrom, testsFor, toDraft,
  type EditorState,
} from "./workoutEditorModel";
import { PieceEditor } from "./PieceEditor";
import { createWorkout, loadWorkout, updateWorkout } from "./workoutService";

const AUDIENCES: { value: WorkoutAudience; label: string }[] = [
  { value: "club", label: "Whole club" }, { value: "squads", label: "Squads" }, { value: "rowers", label: "Rowers" },
];

type EditingPiece = { index: number | null; piece: WorkoutPiece | null };

const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** New or Edit land session (NewWorkoutView; decisions 39, 97): the pieces first, since they decide the reps; then Title
 * (written from the pieces until typed), Date, Time, Zone (hidden on a test day), For, Test day and Notes for rowers.
 * Set (Save when editing) sits top right. Setting tells the rowers; saving changes doesn't alert anyone again. */
export function LandSessionEditor({ clubId, client, workoutId }: { clubId: string; client?: SupabaseClient; workoutId: string | null }) {
  // The id is a prop: the editor sits under the page's `/workouts/*` route, where the router has no `:id` to read.
  const id = workoutId ?? undefined;
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const isNew = id === undefined;
  // The New version styles its editors as dense sub-pages; the Old version keeps its classes.
  const pageClass = useVersion().version === "new" ? "coach-page pe-page d-sub-page" : "coach-page pe-page";

  const [state, setState] = useState<EditorState | null>(null);
  const [initial, setInitial] = useState("");
  const [squads, setSquads] = useState<Squad[]>([]);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [club, setClub] = useState<ClubTestRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retries, setRetries] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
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
        const [allSquads, rowing, tests] = await Promise.all([
          loadSquads(db, clubId), loadMembers(db, clubId), clubTests(db, clubId).catch((): ClubTestRow[] => []),
        ]);
        const loaded = isNew ? newState(startDay) : stateFrom(await loadWorkout(db, id));
        if (!current) return;
        setSquads(allSquads);
        setMembers(rowing);
        setClub(tests);
        setState(loaded);
        setInitial(snapshot(loaded));
      } catch (e) {
        if (current) setLoadError(`Couldn’t load this land session. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, id, retries]);

  const dirty = state !== null && !finished && snapshot(state) !== initial;
  useUnsavedGuard(dirty);

  // Once saved: a new session goes to the list, an edited one back to its page. Waiting for the render that clears `dirty`
  // keeps the leave guard quiet.
  useEffect(() => {
    if (finished) navigate(isNew ? links.workouts : links.workout(id!));
  }, [finished, isNew, id, navigate]);

  const heading = isNew ? "New land session" : "Edit land session";
  if (!state) {
    return (
      <section className={pageClass}>
        <h2 className="wk-title">{heading}</h2>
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
  const stopper = problem(state, tests);
  const auto = autoTitleOf(state, tests);
  const count = recipientCount(state, squads, members);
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
    if (!state || stopper) return;
    setBusy(true);
    setError(null);
    try {
      const db = client ?? getSupabase();
      if (isNew) await createWorkout(db, toDraft(state, tests));
      else await updateWorkout(db, id!, toDraft(state, tests));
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

  return (
    <section className={pageClass}>
      <div className="pe-head">
        <h2 className="wk-title">{heading}</h2>
        <button type="button" className="pe-save" disabled={busy || stopper !== null} onClick={() => void save()}>
          {isNew ? "Set" : "Save"}
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}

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
            ? `${count} rower${count === 1 ? "" : "s"} get “New workout from your coach”.`
            : "Saving changes doesn’t alert anyone again."}
        </p>
      </div>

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

      {stopper && <p className="form-notice">{stopper}</p>}
    </section>
  );
}
