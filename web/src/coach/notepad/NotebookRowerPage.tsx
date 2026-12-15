// Port of NotebookRowerView (CoachNotebookRower, decision 96, NP4): one rower's line across the Notebook. Sessions done,
// their average against target and their fastest piece, then page by page (newest first, today's too) with the pieces,
// the average and how far off target it was. A line opens its notepad page.
import { metresText } from "../../lib/format";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import type { PredictionRunner } from "../predictions/usePredictions";
import * as nb from "../rules/notebookRules";
import type { NotebookLine } from "../rules/notebookRules";
import { grouped, shortName } from "../rules/notepadRules";
import { splitTenthsText, whenText } from "../rules/workoutRules";
import { RowerAvatar } from "../rowers/RowerAvatar";
import { useNotebook } from "./useNotebook";

export function NotebookRowerPage({ rowerId, clubId, client, now, runner }: {
  rowerId: string; clubId: string; client?: SupabaseClient; now?: Date; runner?: PredictionRunner;
}) {
  const book = useNotebook(clubId, { client, now, runner });
  const name = book.fullNames.get(rowerId) ?? "Rower";
  const lines = book.lines(rowerId);
  const summary = nb.summary(lines);
  const pages = lines.filter((l) => !l.isToday).length;
  const tone = (delta: number | null) => (delta === null ? "nb-faint" : delta <= 0 ? "nb-ahead" : "nb-behind");

  return (
    <section className="coach-page np-page">
      <div className="pe-head">
        <Link className="pe-back" to={links.notebook}>‹ Notebook</Link>
        <h1>{name}</h1>
      </div>
      {book.error && (
        <div className="pe-retry">
          <p className="form-error" role="alert">{book.error}</p>
          <button type="button" className="cal-pill-button" onClick={book.retry}>Try again</button>
        </div>
      )}
      {book.loading && <p className="form-notice" aria-busy="true">Loading…</p>}
      {!book.loading && !book.error && (
        <>
          <div className="np-card np-pad">
            <div className="nb-who">
              <RowerAvatar name={name} />
              <div>
                <div className="np-card-title">In the notebook</div>
                <div className="np-meta num">{`${book.squadNames(rowerId)} · last ${pages} ${pages === 1 ? "page" : "pages"}`}</div>
              </div>
            </div>
            {book.predictionError && <p className="form-error" role="alert">{`Targets couldn’t be worked out. ${book.predictionError}`}</p>}
            <div className="rs-stats">
              <Stat value={`${summary.done} of ${summary.of}`} label="sessions" />
              <Stat
                value={!book.targetsReady && !book.predictionError ? "…" : summary.averageDelta === null ? "–" : nb.deltaText(summary.averageDelta)}
                label="avg vs target" className={tone(summary.averageDelta)}
              />
              <Stat value={summary.fastestMs === null ? "–" : splitTenthsText(summary.fastestMs)} label="fastest piece" />
            </div>
          </div>
          <h2 className="pe-heading">Page by page</h2>
          {lines.length === 0 ? (
            <p className="form-notice">{`Nothing for ${shortName(name)} in the notebook yet.`}</p>
          ) : (
            <>
              <ul className="rs-list">
                {lines.map((line) => <LineRow key={line.page.workout.id} line={line} tone={tone} />)}
              </ul>
              <p className="form-notice">
                {`Averages are /500m. Choose a session to open its page.${lines.some((l) => l.isToday) ? " Today’s session is still being written." : ""}`}
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

function Stat({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  return (
    <div className="rs-stat">
      <span className={`rs-stat-value num ${className}`}>{value}</span>
      <span className="rs-stat-label">{label}</span>
    </div>
  );
}

function LineRow({ line, tone }: { line: NotebookLine; tone: (d: number | null) => string }) {
  const row = line.row;
  const test = nb.isTestPage(line.page);
  const delta = test ? null : nb.rowAverageDelta(row);
  const average = nb.rowAverage(row);
  const day = whenText(line.page.workout);
  let dateLine = line.page.workout.zone ? `${day} · ${line.page.workout.zone}` : day;
  let pieces: string;
  if (test) {
    if (row.metres !== null && line.page.reps[0]?.kind === "time") dateLine = `${day} · ${metresText(row.metres)}`;
    else if (row.timeMs !== null) dateLine = `${day} · ${splitTenthsText(row.timeMs)}`;
    else dateLine = day;
    pieces = { posted: "from their post", noted: "you noted", satOut: "sat out", none: "not yet" }[row.origin];
  } else {
    pieces = row.splits.map((s, i) => (row.satOut[i] ? "out" : s === null ? "–" : splitTenthsText(s))).join(" · ");
  }
  return (
    <li className="rs-row">
      <Link className="nb-line num" to={links.notepad(line.page.workout.id)}>
        <span className="nb-line-top">
          <span className="rs-name">{line.isToday ? `${line.page.workout.title} · today` : line.page.workout.title}</span>
          <span className={average === null ? "nb-faint" : ""}>{average === null ? "–" : splitTenthsText(average)}</span>
          <span className={`nb-delta ${tone(delta)}`}>{delta === null ? "" : nb.deltaText(delta)}</span>
        </span>
        <span className="nb-line-bottom np-meta">
          <span>{dateLine}</span>
          <span>{pieces}</span>
        </span>
      </Link>
    </li>
  );
}
