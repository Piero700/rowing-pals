// Port of NotebookView (CoachNotebook, decision 96, NP4): one page per past workout with a notepad, any scores or a post,
// opening on the newest. A squad filter, Splits | Against target, the page turned with the arrows, page dots, and each
// page's rowers (a name opens their line), the squad's averages, Notes, "6 posted · 4 you noted" and Edit page.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import type { PredictionRunner } from "../predictions/usePredictions";
import * as nb from "../rules/notebookRules";
import type { NotebookPage as Page, NotebookRow } from "../rules/notebookRules";
import { grouped } from "../rules/notepadRules";
import { rateText, splitTenthsText, whenText } from "../rules/workoutRules";
import { useVersion } from "../version/VersionContext";
import { useNotebook } from "./useNotebook";

interface Shown {
  text: string;
  tone?: "faint" | "secondary" | "ahead" | "behind";
  bold?: boolean;
  /** The cell opens this page (the new version's "not yet": the rower, to chase). */
  to?: string;
}

const dash: Shown = { text: "–", tone: "faint" };
const deltaCell = (delta: number | null): Shown =>
  delta === null ? dash : { text: nb.deltaText(delta), tone: delta <= 0 ? "ahead" : "behind", bold: true };

export function NotebookPage({ clubId, client, now, runner }: { clubId: string; client?: SupabaseClient; now?: Date; runner?: PredictionRunner }) {
  const book = useNotebook(clubId, { client, now, runner });
  const isNew = useVersion().version === "new";
  const [squadId, setSquadId] = useState<string | null>(null);
  const [againstTarget, setAgainstTarget] = useState(false);
  const pages = book.pages(squadId);
  const [index, setIndex] = useState<number | null>(null);
  const squadLabel = useId();
  // Opens on the newest page, and again on picking a squad.
  useEffect(() => setIndex(null), [squadId]);
  const at = index === null ? pages.length - 1 : Math.min(index, pages.length - 1);
  const page = at >= 0 ? pages[at] : null;
  const squads = [...book.squads].sort((a, b) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" }));

  return (
    <section className="coach-page np-page">
      <div className="pe-head">
        <Link className="pe-back" to={links.workouts}>‹ Workouts</Link>
        <h1>Notebook</h1>
        <label className="np-squad">
          <span id={squadLabel} className="coach-visually-hidden">Squad</span>
          <select className="cal-pill-button" aria-labelledby={squadLabel} value={squadId ?? ""} onChange={(e) => setSquadId(e.target.value || null)}>
            <option value="">All squads</option>
            {squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      <div className="pe-chips np-modes" role="group" aria-label="Show">
        <button type="button" className="cmp-seg" aria-pressed={!againstTarget} onClick={() => setAgainstTarget(false)}>Splits</button>
        <button type="button" className="cmp-seg" aria-pressed={againstTarget} onClick={() => setAgainstTarget(true)}>Against target</button>
      </div>
      {book.error && (
        <div className="pe-retry">
          <p className="form-error" role="alert">{book.error}</p>
          <button type="button" className="cal-pill-button" onClick={book.retry}>Try again</button>
        </div>
      )}
      {book.loading && <p className="form-notice" aria-busy="true">Loading…</p>}
      {againstTarget && !book.loading && !book.targetsReady && !book.predictionError && <p className="form-notice" aria-busy="true">Working out targets…</p>}
      {againstTarget && book.predictionError && <p className="form-error" role="alert">{`Targets couldn’t be worked out. ${book.predictionError}`}</p>}
      {!book.loading && !book.error && !page && (
        <p className="form-notice">No pages yet. A workout gets a page here once its day is over and a rower has posted for it, or a coach has used its notepad.</p>
      )}
      {page && (
        <>
          <div className="np-card">
            <div className="nb-page-head">
              <button type="button" className="nb-arrow" aria-label="Older page" title="Older page" disabled={at <= 0} onClick={() => setIndex(at - 1)}>‹</button>
              <div className="nb-page-title num">
                <span className="np-meta">{whenText(page.workout)}</span>
                <h2 className="wk-title">{page.workout.title}</h2>
                <span className="np-meta">{subtitle(page)}</span>
              </div>
              <button type="button" className="nb-arrow" aria-label="Newer page" title="Newer page" disabled={at >= pages.length - 1} onClick={() => setIndex(at + 1)}>›</button>
            </div>
            {isNew && pageHasNoScores(page)
              ? (
                <div className="np-pad np-empty-state">
                  <p className="np-meta">No scores yet for this session</p>
                  <Link className="cal-pill-button" to={links.notepad(page.workout.id)}>Add scores</Link>
                </div>
              )
              : <PageTable page={page} againstTarget={againstTarget} linkNotYet={isNew} />}
          </div>
          {page.notes !== "" && (
            <div className="np-block">
              <span className="np-kicker">Notes</span>
              <p className="nb-notes">{page.notes}</p>
            </div>
          )}
          <div className="nb-foot">
            <span className="np-meta num">{nb.sourcesText(page)}</span>
            <Link className="cal-pill-button" to={links.notepad(page.workout.id)}>Edit page</Link>
          </div>
          <div className="nb-dots" role="img" aria-label={`Page ${at + 1} of ${pages.length}`}>
            {pages.map((p, i) => <span key={p.workout.id} className={`nb-dot${i === at ? " nb-dot-on" : ""}`} />)}
          </div>
          <p className="np-meta num nb-centre">{`Page ${at + 1} of ${pages.length} · use the arrows to turn the page · choose a name to see their line`}</p>
        </>
      )}
    </section>
  );
}

/** "AT · target 1:42.0 · rate 26–28", or "Test · results on the club board". */
function subtitle(page: Page): string {
  if (nb.isTestPage(page)) return "Test · results on the club board";
  const pieces = page.workout.pieces ?? [];
  const parts: string[] = [];
  if (page.workout.zone) parts.push(page.workout.zone);
  const split = pieces[0]?.splitMs ?? null;
  if (split !== null) parts.push(`target ${splitTenthsText(split)}`);
  const rate = rateText(pieces);
  if (rate !== null) parts.push(`rate ${rate}`);
  return parts.length > 0 ? parts.join(" · ") : page.workout.testKey != null ? "Test" : "Erg workout";
}

/** Nobody has a split, a sat-out mark or a test result on the page. */
function pageHasNoScores(page: Page): boolean {
  return page.rows.every((r) => r.origin === "none" && r.splits.every((s) => s === null) && !r.satOut.some(Boolean));
}

function columns(page: Page): string[] {
  if (nb.isTestPage(page)) return [page.reps[0]?.kind === "time" ? "Metres" : "Time", "Split"];
  return [...page.reps.map((_, i) => String(i + 1)), "Avg"];
}

function rowCells(row: NotebookRow, page: Page, againstTarget: boolean, linkNotYet = false): Shown[] {
  if (nb.isTestPage(page)) {
    const timed = page.reps[0]?.kind === "time";
    const result = timed ? (row.metres === null ? null : grouped(row.metres)) : (row.timeMs === null ? null : splitTenthsText(row.timeMs));
    const split = row.splits[0] ?? null;
    if (result === null || split === null) return [{ text: "not yet", tone: "faint", to: linkNotYet ? links.rower(row.rowerId) : undefined }, dash];
    return [{ text: result, bold: true }, { text: splitTenthsText(split), tone: "secondary" }];
  }
  if (nb.isAllSatOut(row)) return [...row.splits.map((): Shown => ({ text: "out", tone: "faint" })), dash];
  const value = (split: number | null, target: number | null, bold: boolean): Shown => {
    if (split === null) return dash;
    if (againstTarget) return target === null ? dash : deltaCell(split - target);
    return { text: splitTenthsText(split), bold };
  };
  return [
    ...row.splits.map((split, rep): Shown => (row.satOut[rep] ? { text: "out", tone: "faint" } : value(split, row.targets[rep] ?? null, false))),
    value(nb.rowAverage(row), nb.rowAverageTarget(row), true),
  ];
}

function squadCells(page: Page, againstTarget: boolean): Shown[] {
  if (nb.isTestPage(page)) {
    const timed = page.reps[0]?.kind === "time";
    const metres = nb.mean(page.rows.map((r) => r.metres));
    const time = nb.squadTime(page);
    const result = timed ? (metres === null ? null : grouped(metres)) : (time === null ? null : splitTenthsText(time));
    const split = nb.squadSplits(page)[0] ?? null;
    return [result === null ? dash : { text: result, bold: true }, split === null ? dash : { text: splitTenthsText(split), tone: "secondary" }];
  }
  if (againstTarget) return [...nb.squadDeltas(page), nb.squadAverageDelta(page)].map(deltaCell);
  return [...nb.squadSplits(page), nb.squadAverage(page)].map((s) => (s === null ? dash : { text: splitTenthsText(s), bold: true }));
}

function ShownCell({ cell }: { cell: Shown }) {
  const tone = cell.tone ? ` nb-${cell.tone}` : "";
  return <td className={`num nb-value${tone}${cell.bold ? " nb-bold" : ""}`}>{cell.to ? <Link className="nb-name" to={cell.to}>{cell.text}</Link> : cell.text}</td>;
}

function PageTable({ page, againstTarget, linkNotYet }: { page: Page; againstTarget: boolean; linkNotYet: boolean }) {
  const heads = columns(page);
  return (
    <div className="np-scroll" role="group" aria-label={`${page.workout.title} scores`} tabIndex={0}>
      <table className="np-table nb-table">
        <thead>
          <tr>
            <th scope="col" className="np-name">Rower</th>
            {heads.map((h) => <th key={h} scope="col" className="num nb-value">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {page.rows.map((row) => (
            <tr key={row.rowerId}>
              <th scope="row" className="np-name"><Link className="nb-name" to={links.notebookRower(row.rowerId)}>{row.name}</Link></th>
              {rowCells(row, page, againstTarget, linkNotYet).map((c, i) => <ShownCell key={i} cell={c} />)}
            </tr>
          ))}
          <tr className="nb-squad">
            <th scope="row" className="np-name np-secondary">Squad</th>
            {squadCells(page, againstTarget).map((c, i) => <ShownCell key={i} cell={{ ...c, bold: true }} />)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
