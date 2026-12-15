// The Results tab of an erg session (decision 130): what used to be its results page and its Notepad, as one table. Rowers
// down, reps across, then the average, from their own posts and from what the club's coaches type here or scan on the
// iPhone; a post wins. On a standard test day the typed times can be saved as test times. A coach's text and tables follow.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { ErgOrderDialog } from "../notepad/ErgOrderDialog";
import { TableBlock, TextBlock } from "../notepad/NotepadBlocks";
import { NotepadEntryBar } from "../notepad/NotepadEntryBar";
import { useNotepad } from "../notepad/useNotepad";
import { useNotepadLeave } from "../notepad/useNotepadLeave";
import type { PredictionRunner } from "../predictions/usePredictions";
import * as nb from "../rules/notebookRules";
import * as rules from "../rules/notepadRules";
import type { CoachWorkout } from "../rules/calendarTypes";
import { isOver, isTestDay, rateText, restText, whenText } from "../rules/workoutRules";
import { useToday } from "../shared/useToday";
import { ResultsTable, type ResultsView } from "./ResultsTable";
import { ShareWorkoutDialog } from "./ShareWorkoutCard";
import { CountsCell, CountsHeading, TestTimesBar, TestTimesDialog } from "./TestTimesPanel";
import { useTargets } from "./useTargets";
import { useTestTimes } from "./useTestTimes";

type Filter = "all" | "done" | "notYet";

/** Fewer rowers than this and the squad's average would be somebody's own split, so the shared picture leaves it out. */
export const MIN_SHARED_AVERAGE = 3;

/** `named` shows its title, day and who it's for, when the page round it is another session's. */
export function ResultsTab({
  workoutId, clubId, clubName, client, now, runner, named = false,
}: {
  workoutId: string; clubId: string; clubName: string | null; client?: SupabaseClient; now?: Date;
  runner?: PredictionRunner; named?: boolean;
}) {
  const today = useToday(now);
  const np = useNotepad(workoutId, clubId, client);
  useNotepadLeave(np);
  const targets = useTargets(clubId, today, { client, runner });
  const tests = useTestTimes(np, today, client);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<ResultsView>("splits");
  const [sharing, setSharing] = useState(false);
  const [ordering, setOrdering] = useState(false);

  const { workout, pageWith } = np;
  const { target } = targets;
  const page = useMemo(() => (workout ? pageWith((rowerId, piece) => target(workout, rowerId, piece)) : null), [workout, pageWith, target]);
  const shared = useMemo(() => {
    if (!page) return null;
    const enough = nb.squadSplits(page).map((ms, rep) => (page.rows.filter((r) => r.splits[rep] !== null).length >= MIN_SHARED_AVERAGE ? ms : null));
    return enough.some((ms) => ms !== null) ? enough : null;
  }, [page]);
  const pictured = useMemo(() => workout && { ...workout, pieces: rules.piecesOfWorkout(workout) }, [workout]);

  if (!workout || !page) {
    return (
      <section className="wk-page rs-page np-page">
        {np.loadError ? (
          <div className="pe-retry">
            <p className="form-error" role="alert">{np.loadError}</p>
            <button type="button" className="cal-pill-button" onClick={np.retry}>Try again</button>
          </div>
        ) : <p className="form-notice" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const over = isOver(workout, today);
  const isDone = (row: nb.NotebookRow) => nb.statusOf(page, row, over).kind === "done";
  const done = page.rows.filter(isDone).length;
  // The rower being typed for stays, so Next never walks onto a row that isn't there.
  const rows = page.rows.filter((r) => filter === "all" || r.rowerId === np.selection?.rowerId || isDone(r) === (filter === "done"));
  const hasPieces = np.reps[0] !== null;
  const noScores = page.rows.length > 0 && page.rows.every((r) => r.origin === "none" && !r.hasPost);
  const first = np.rowers[0] ? { rowerId: np.rowers[0].id, rep: 0 } : null;
  const details = properties(workout, np.audienceText, named);
  const sources = nb.sourcesText(page);

  return (
    <section className="wk-page rs-page np-page">
      {named && (
        <h2 className="wk-title num rs-title">{workout.title} <Link className="cal-text-button" to={`${links.ergSession(workout.id)}?tab=notes`}>Its own page and notes</Link></h2>
      )}
      <dl className="sp-props">
        {details.map(([label, value]) => (
          <div key={label} className="sp-prop"><dt className="sp-prop-label">{label}</dt><dd className="sp-prop-value num">{value}</dd></div>
        ))}
      </dl>
      {np.loadError && (
        <div className="pe-retry">
          <p className="form-error" role="alert">{np.loadError}</p>
          <button type="button" className="cal-pill-button" onClick={np.retry}>Try again</button>
        </div>
      )}

      {np.rowers.length === 0 ? <p className="form-notice">Nobody is in this erg session yet. Choose who it’s for with Edit.</p> : (
        <>
          <div className="er-tools">
            <div className="cmp-period" role="group" aria-label="Show">
              {([["all", `All ${page.rows.length}`], ["done", `Done ${done}`], ["notYet", `${over ? "Not done" : "Not yet"} ${page.rows.length - done}`]] as const).map(([id, label]) => (
                <button key={id} type="button" className="cmp-seg num" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
              ))}
            </div>
            {hasPieces && !np.isTestPage && (
              <div className="cmp-period" role="group" aria-label="Numbers">
                <button type="button" className="cmp-seg" aria-pressed={view === "splits"} onClick={() => setView("splits")}>Splits</button>
                <button type="button" className="cmp-seg" aria-pressed={view === "target"} onClick={() => setView("target")}>vs target</button>
              </div>
            )}
            {sources !== "" && <span className="np-meta num">{sources}</span>}
            <div className="er-actions">
              <button type="button" className="cal-pill-button" onClick={() => setOrdering(true)}>Erg order</button>
              <button type="button" className="cal-pill-button" onClick={() => setSharing(true)}>Share results</button>
            </div>
          </div>

          {hasPieces && !np.isTestPage && targets.pending && <p className="form-notice" aria-busy="true">Working out targets…</p>}
          {hasPieces && !np.isTestPage && targets.error && (
            <div className="pe-retry">
              <p className="form-error" role="alert">{targets.error}</p>
              <button type="button" className="cal-pill-button" onClick={targets.retry}>Try again</button>
            </div>
          )}
          {noScores && !np.selection && (
            <div className="np-empty-state">
              <p className="np-meta">No scores yet. They show here as rowers post, or type them off the monitors.</p>
              <button type="button" className="cal-pill-button" onClick={() => first && np.select(first)}>Add scores</button>
            </div>
          )}
          <ResultsTable np={np} page={page} rows={rows} view={np.isTestPage || !hasPieces ? "splits" : view} isOver={over} targetsKnown={!targets.pending && targets.error === null}
            counts={tests.active ? {
              heading: <CountsHeading tests={tests} />,
              cell: (id) => <CountsCell tests={tests} rowerId={id} name={np.rowers.find((r) => r.id === id)?.name ?? ""} />,
            } : undefined} />
          {tests.active && <TestTimesBar tests={tests} />}
          {tests.noPiece && <p className="np-meta">{`These can’t count as their ${tests.test?.label}: the session needs exactly one piece that is the test. Change its pieces with Edit.`}</p>}
        </>
      )}

      {np.blocks.map((block) => {
        const change = (b: rules.NotepadBlock) => np.setBlocks((all) => all.map((x) => (x.id === b.id ? b : x)));
        const remove = () => np.setBlocks((all) => all.filter((x) => x.id !== block.id));
        return block.kind === "text"
          ? <TextBlock key={block.id} block={block} onChange={change} onRemove={remove} />
          : <TableBlock key={block.id} block={block} onChange={change} onRemove={remove} />;
      })}
      <div className="np-add">
        <button type="button" className="cal-pill-button" disabled={!rules.canAddBlock(np.blocks)}
          onClick={() => np.setBlocks((all) => (rules.canAddBlock(all) ? [...all, rules.newText()] : all))}>Add text</button>
        <button type="button" className="cal-pill-button" disabled={!rules.canAddBlock(np.blocks)}
          onClick={() => np.setBlocks((all) => (rules.canAddBlock(all) ? [...all, rules.newTable()] : all))}>Add table</button>
      </div>
      {np.error && !np.selection && <p className="form-error" role="alert">{np.error}</p>}
      <NotepadEntryBar np={np} />

      {ordering && <ErgOrderDialog rowers={np.rowers} onMove={np.moveRower} onClose={() => setOrdering(false)} />}
      {sharing && pictured && <ShareWorkoutDialog workout={pictured} clubName={clubName ?? "Your club"} squads={np.squads} averages={shared} onClose={() => setSharing(false)} />}
      {tests.pending && <TestTimesDialog tests={tests} />}
    </section>
  );
}

/** The property rows: Zone (or Test), then Rest, Rate and Plan notes when there are any; when and who for if it's `named`. */
function properties(workout: CoachWorkout, audience: string, named: boolean): [string, string][] {
  const pieces = workout.pieces ?? [];
  const rows: [string, string][] = named ? [["When", whenText(workout)], ["For", audience]] : [];
  rows.push(["Zone", isTestDay(workout) ? "Test" : (workout.zone ?? "UT2")]);
  const rest = restText(pieces);
  if (rest !== null) rows.push(["Rest", rest]);
  const rate = rateText(pieces);
  if (rate !== null) rows.push(["Rate", rate]);
  if (workout.description) rows.push(["Told rowers", workout.description]);
  return rows;
}
