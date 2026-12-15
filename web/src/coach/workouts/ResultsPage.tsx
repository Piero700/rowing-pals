// Port of WorkoutResultsView (decisions 49, 51): one set workout's results. How many have done it, partly or not yet; a
// filter; and each rower's reps against their own target split (− faster, + slower). On a laptop every rep sits in one row.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { parseDay } from "../rules/calendarRules";
import { usePredictions, type PredictionRunner, defaultRunner } from "../predictions/usePredictions";
import { loadRosterData, type RosterData } from "../predictions/rosterData";
import type { CoachWorkout } from "../rules/calendarTypes";
import {
  audienceText, deltaText, isOver, isTestDay, rateText, restText, splitTenthsText, whenText, type WorkoutLinkedSession,
} from "../rules/workoutRules";
import { RowerAvatar } from "../rowers/RowerAvatar";
import { FlagChip } from "../rowers/FlagChip";
import { useToday } from "../shared/useToday";
import { useWide } from "../shell/useWide";
import { useVersion } from "../version/VersionContext";
import { counts, resultRows, shownRows, type RepCell, type ResultFilter, type ResultRow } from "./resultsModel";
import { ShareWorkoutDialog } from "./ShareWorkoutCard";
import { deleteWorkout, linkedSessions, loadWorkout, workoutAudiences } from "./workoutService";

interface Loaded {
  workout: CoachWorkout;
  audience: Set<string>;
  sessions: WorkoutLinkedSession[];
  roster: RosterData;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export function ResultsPage({
  workoutId, clubId, clubName, client, now, runner = defaultRunner, onChanged,
}: {
  workoutId: string; clubId: string; clubName: string | null; client?: SupabaseClient; now?: Date;
  runner?: PredictionRunner; onChanged: () => void;
}) {
  const navigate = useNavigate();
  const wide = useWide();
  const isNewVersion = useVersion().version === "new";
  const today = useToday(now);
  const [loaded, setLoaded] = useState<{ id: string; value: Loaded } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [asking, setAsking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"load" | "delete">("load");

  // Only the latest load applies: an answer for another workout, or an earlier try, is dropped.
  useEffect(() => {
    let current = true;
    setError(null);
    setFailed("load");
    (async () => {
      try {
        const db = client ?? getSupabase();
        const workout = await loadWorkout(db, workoutId);
        const asOf = parseDay(today) ?? new Date();
        const [audiences, sessions, roster] = await Promise.all([
          workoutAudiences(db, [workoutId]), linkedSessions(db, [workoutId]), loadRosterData(db, clubId, asOf),
        ]);
        if (current) setLoaded({ id: workoutId, value: { workout, audience: audiences.get(workoutId) ?? new Set(), sessions, roster } });
      } catch (e) {
        if (current) setError(`Couldn’t load this workout. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [workoutId, clubId, client, tries, today]);

  const fresh = loaded !== null && loaded.id === workoutId ? loaded.value : null;
  // Targets come from today's prediction, as on the iPhone.
  const asOfs = useMemo(() => [parseDay(today) ?? new Date()], [today]);
  const { predictions, error: predictionError, settledFor } = usePredictions(fresh?.roster ?? null, asOfs, runner);
  const settled = fresh !== null && settledFor === fresh.roster;

  const rows = useMemo(
    () => (fresh && settled
      ? resultRows({ workout: fresh.workout, audience: fresh.audience, sessions: fresh.sessions, roster: fresh.roster, predictions, today, predictionsFailed: predictionError !== null })
      : null),
    [fresh, settled, predictions, today, predictionError],
  );

  async function remove() {
    setAsking(false);
    setBusy(true);
    try {
      await deleteWorkout(client ?? getSupabase(), workoutId);
      onChanged();
      navigate(links.workouts);
    } catch (e) {
      setFailed("delete");
      setError(`Couldn’t delete the workout. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  const workout = fresh?.workout ?? null;
  const over = workout ? isOver(workout, today) : false;
  const squads = useMemo(() => Object.fromEntries((fresh?.roster.squads ?? []).map((s) => [s.id, s.name])), [fresh]);
  const names = useMemo(() => Object.fromEntries((fresh?.roster.profiles ?? []).map((p) => [p.id, p.display_name])), [fresh]);
  const tally = rows ? counts(rows) : { done: 0, partly: 0, notYet: 0 };
  const shown = rows ? shownRows(rows, filter) : [];
  const pieces = workout?.pieces ?? [];

  return (
    <section className="coach-page pe-page rs-page">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!workout && !error && <p className="form-notice" aria-busy="true">Loading…</p>}
      {error && (
        <button type="button" className="cal-pill-button" onClick={() => (failed === "delete" ? void remove() : setTries((n) => n + 1))}>Try again</button>
      )}
      {workout && (
        <>
          {isNewVersion ? (
            // New version: the title, then the workout's properties as label-and-value rows (the detail column's pattern).
            <div className="rs-card">
              <h2 className="wk-title num rs-title">{workout.title}</h2>
              <dl className="sp-props">
                {properties(workout, audienceText(workout, squads, names)).map(([label, value]) => (
                  <div key={label} className="sp-prop">
                    <dt className="sp-prop-label">{label}</dt>
                    <dd className="sp-prop-value num">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="rs-stats">
                <Stat value={tally.done} label="done" />
                <Stat value={tally.partly} label="partly" />
                <Stat value={tally.notYet} label={over ? "absent" : "not yet"} />
              </div>
            </div>
          ) : (
          <div className="rs-card">
            <div className="rs-card-row">
              <span className="rs-when num">{whenText(workout)}</span>
              <span className="wk-chip">{isTestDay(workout) ? "Test" : (workout.zone ?? "UT2")}</span>
            </div>
            <h2 className="wk-title num rs-title">{workout.title}</h2>
            <p className="rs-line num">{summaryLine(workout, audienceText(workout, squads, names))}</p>
            {workout.description && <p className="rs-notes">{workout.description}</p>}
            <div className="rs-stats">
              <Stat value={tally.done} label="done" />
              <Stat value={tally.partly} label="partly" />
              <Stat value={tally.notYet} label={over ? "absent" : "not yet"} />
            </div>
          </div>
          )}

          <div className="wk-actions rs-actions">
            <button type="button" className="cal-pill-button" onClick={() => setSharing(true)}>Share workout</button>
            <Link className="cal-pill-button" to={links.editWorkout(workout.id)}>Edit</Link>
            <Link className="cal-pill-button" to={links.notepad(workout.id)}>Open notepad</Link>
            <button type="button" className="bt-delete" disabled={busy} onClick={() => setAsking(true)}>Delete</button>
          </div>

          {rows === null && !predictionError && <p className="form-notice" aria-busy="true">Working out targets…</p>}
          {predictionError && <p className="form-error" role="alert">{`Targets couldn’t be worked out. ${predictionError}`}</p>}
          {rows !== null && (
            <>
              <div className="cmp-period rs-filter" role="group" aria-label="Show">
                {([["all", `All ${rows.length}`], ["done", "Done"], ["notYet", over ? "Absent" : "Not yet"]] as const).map(([id, label]) => (
                  <button key={id} type="button" className="cmp-seg" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
                ))}
              </div>
              <div className="rs-section-head">
                <h3 className="pe-heading">{pieces.length === 0 ? "Rowers" : "Splits against target"}</h3>
                {pieces.length > 0 && <span className="rs-legend">− faster · + slower</span>}
              </div>
              <ul className="rs-list">
                {shown.map((row) => <RowerResult key={row.id} row={row} hasPieces={pieces.length > 0} wide={wide} />)}
              </ul>
              <p className="form-notice num">{`Showing ${shown.length} of ${rows.length}.`}</p>
            </>
          )}
        </>
      )}
      {asking && workout && (
        <SeriesChoice title={`Delete ${workout.title}?`} message="It disappears for everyone it was set for. Sessions already linked to it stay, unlinked."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
      {sharing && workout && <ShareWorkoutDialog workout={workout} clubName={clubName ?? "Your club"} squads={squads} onClose={() => setSharing(false)} />}
    </section>
  );
}

/** The New version's property rows: When, Zone (or Test), For, then Rest, Rate and Notes when there are any. */
function properties(workout: CoachWorkout, audience: string): [string, string][] {
  const pieces = workout.pieces ?? [];
  const rows: [string, string][] = [
    ["When", whenText(workout)],
    ["Zone", isTestDay(workout) ? "Test" : (workout.zone ?? "UT2")],
    ["For", audience],
  ];
  const rest = restText(pieces);
  if (rest !== null) rows.push(["Rest", rest]);
  const rate = rateText(pieces);
  if (rate !== null) rows.push(["Rate", rate]);
  if (workout.description) rows.push(["Notes", workout.description]);
  return rows;
}

/** "Senior men, Senior women · rest 5:00 · rate 26–28". */
function summaryLine(workout: CoachWorkout, audience: string): string {
  const pieces = workout.pieces ?? [];
  const parts = [audience];
  const rest = restText(pieces);
  if (rest !== null) parts.push(`rest ${rest}`);
  const rate = rateText(pieces);
  if (rate !== null) parts.push(`rate ${rate}`);
  return parts.join(" · ");
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rs-stat">
      <span className="rs-stat-value num">{value}</span>
      <span className="rs-stat-label">{label}</span>
    </div>
  );
}

function StatusChip({ row }: { row: ResultRow }) {
  const s = row.status;
  if (s.kind === "done") return <span className="rc-chip rs-done">Done</span>;
  if (s.kind === "partly") return <FlagChip text={`${s.completed} of ${s.total}`} />;
  if (s.kind === "absent") return <FlagChip text="Absent" warning />;
  return <FlagChip text="Not yet" />;
}

function RowerResult({ row, hasPieces, wide }: { row: ResultRow; hasPieces: boolean; wide: boolean }) {
  const isNew = useVersion().version === "new";
  const showsReps = hasPieces && row.status.kind !== "notYet" && row.status.kind !== "absent";
  const who = (
    <>
      <RowerAvatar name={row.name} />
      <span className="rs-row-text">
        <span className="rs-name">{row.name}</span>
        <span className="rs-target num">{row.targetText}</span>
      </span>
    </>
  );
  return (
    <li className="rs-row" id={isNew ? `result-${row.id}` : undefined}>
      {isNew && row.status.kind === "notYet" ? (
        // A link can't sit inside a link: the chip leads to this rower's row, the name still opens the rower.
        <div className="rs-row-line">
          <Link className="rs-row-head" to={links.rower(row.id)}>{who}</Link>
          <a className="rs-chip-link" href={`#result-${row.id}`}><FlagChip text="Not yet" /></a>
        </div>
      ) : (
        <Link className="rs-row-head" to={links.rower(row.id)}>
          {who}
          <StatusChip row={row} />
        </Link>
      )}
      {showsReps && (
        <div
          className={wide ? "rs-reps rs-reps-row" : "rs-reps rs-reps-grid"}
          {...(wide ? { role: "group", tabIndex: 0, "aria-label": `${row.name}’s reps` } : {})}
        >
          {row.reps.map((rep) => <Rep key={rep.index} rep={rep} />)}
        </div>
      )}
    </li>
  );
}

/** A rep's split with how far it was from target: green when on or under it, red when over (the app's own colours). */
function Rep({ rep }: { rep: RepCell }) {
  if (rep.splitMs === null) return <span className="rs-rep rs-rep-none" aria-label={`Rep ${rep.index + 1}: not rowed`}>—</span>;
  const ahead = rep.targetMs !== null && rep.splitMs <= rep.targetMs;
  const delta = rep.targetMs === null ? null : deltaText(rep.splitMs, rep.targetMs);
  return (
    <span className="rs-rep" data-rep={rep.index + 1} aria-label={`Rep ${rep.index + 1}: ${splitTenthsText(rep.splitMs)}${delta ? `, ${delta} against target` : ""}`}>
      <span className="rs-rep-split num">{splitTenthsText(rep.splitMs)}</span>
      {delta !== null && <span className={`rs-rep-delta num ${ahead ? "rs-ahead" : "rs-behind"}`}>{delta}</span>}
    </span>
  );
}
