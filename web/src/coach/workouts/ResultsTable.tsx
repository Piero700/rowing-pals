// An erg session's one table (decision 130): rowers down in erg order, reps across, then the average. Each box says where
// its number came from: a filled dot is the rower's own post, a ring is one a coach typed or scanned. Choosing a box opens
// the typing bar. A test has its Time (or Metres), Split and Rate, and its 500m splits open under the rower.
import { Fragment, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import type { Notepad, NotepadRower } from "../notepad/useNotepad";
import * as nb from "../rules/notebookRules";
import type { NotebookPage, NotebookRow } from "../rules/notebookRules";
import * as rules from "../rules/notepadRules";
import type { Cell, RowStatus, Spot } from "../rules/notepadRules";
import { splitTenthsText } from "../rules/workoutRules";

export type ResultsView = "splits" | "target";

const hasValue = (c: Cell): c is Extract<Cell, { splitMs: number }> => c.kind === "posted" || c.kind === "noted";
const sameSpot = (a: Spot | null, b: Spot) => a !== null && a.rowerId === b.rowerId && a.rep === b.rep;
export const tone = (deltaMs: number | null): string => (deltaMs === null ? "np-faint" : deltaMs <= 0 ? "rs-ahead" : "rs-behind");

/** Where a number came from: filled for a post, a ring for a coach's. */
export const Mark = ({ kind }: { kind: "posted" | "noted" }) => <span className={kind === "posted" ? "np-dot" : "np-dot er-ring"} aria-hidden="true" />;

/** "2 of 3", "Sat out", "Not yet", "Absent"; nothing for a rower who has done it. */
function statusText(s: RowStatus): string | null {
  switch (s.kind) {
    case "done": return null;
    case "partly": return `${s.completed} of ${s.total}`;
    case "satOut": return "Sat out";
    case "notYet": return "Not yet";
    case "absent": return "Absent";
  }
}

/** "Target 1:42.0", or "Target 1:42.0–1:46.0" when the pieces' targets differ. */
function targetText(row: NotebookRow, settled: boolean): string | null {
  const known = row.targets.filter((t): t is number => t !== null);
  if (known.length === 0) return settled ? "No target yet" : null;
  const [low, high] = [Math.min(...known), Math.max(...known)];
  return low === high ? `Target ${splitTenthsText(low)}` : `Target ${splitTenthsText(low)}–${splitTenthsText(high)}`;
}

/** One box. The chosen one shows what is being typed as soon as it reads as a split. */
function Box({ np, row, rower, rep, view, isTest }: { np: Notepad; row: NotebookRow; rower: NotepadRower; rep: number; view: ResultsView; isTest: boolean }) {
  const spot = { rowerId: rower.id, rep };
  const selected = sameSpot(np.selection, spot);
  const typing = selected && np.hasTyped ? np.typedEntry : null;
  const shown: Cell = typing ? { kind: "noted", splitMs: typing.splitMs } : row.cells[rep];
  const piece = np.reps[rep] ?? null;
  const target = row.targets[rep];
  const delta = hasValue(shown) && target !== null ? shown.splitMs - target : null;

  let text = "–";
  let under: string | null = null;
  if (shown.kind === "satOut") text = "out";
  if (hasValue(shown)) {
    const split = splitTenthsText(shown.splitMs);
    if (view === "target") text = delta === null ? "–" : nb.deltaText(delta);
    else if (piece?.kind === "time") {
      text = rules.grouped((typing ? typing.distanceM : np.metresAtSpot(spot)) ?? rules.metresAt(shown.splitMs, piece) ?? 0);
      under = isTest ? null : split;
    } else if (isTest) {
      text = typing ? splitTenthsText(typing.timeMs ?? rules.timeAt(typing.splitMs, piece) ?? typing.splitMs) : np.testLine(rower.id).result;
    } else text = split;
  }
  const place = np.reps.length > 1 ? `${rower.name}, piece ${rep + 1}` : rower.name;
  const source = shown.kind === "posted" ? ", from their own post" : shown.kind === "noted" ? ", typed by a coach" : "";
  const said = shown.kind === "empty" ? "empty" : shown.kind === "satOut" ? "sat out"
    : `${view === "target" && delta !== null ? `${text} against target` : view === "target" ? `${splitTenthsText(shown.splitMs)}, no target` : text}${source}`;
  return (
    <button
      type="button" className={`np-box num${selected ? " np-selected" : ""}${hasValue(shown) ? "" : " np-faint"}`}
      aria-pressed={selected} aria-label={`${place}: ${said}`} data-spot={rules.spotKey(spot)} onClick={() => np.select(spot)}
    >
      {hasValue(shown) && <Mark kind={shown.kind} />}
      <span className={`np-box-stack${view === "target" && hasValue(shown) ? ` ${tone(delta)}` : ""}`}>
        <span>{text}</span>
        {under && <span className="np-box-sub">{under}</span>}
      </span>
    </button>
  );
}

/** "500m splits" for a piece split every 500m (a 2k's four), "Splits" otherwise. */
function splitsName(np: Notepad, count: number): string {
  const piece = np.reps[0] ?? null;
  return piece?.kind === "distance" && count > 0 && Math.trunc(piece.value / count) === 500 ? "500m splits" : "Splits";
}

/** A test's splits under its rower, with where they came from. */
function SplitsRow({ np, rowerId, columns }: { np: Notepad; rowerId: string; columns: number }) {
  const line = np.testLine(rowerId);
  const name = splitsName(np, line.splits.length);
  const timed = np.reps[0]?.kind === "time";
  const none = line.splits.length === 0;
  const source = line.source === "post"
    ? none ? "Their post doesn’t have 500m splits: it was posted before they were kept, or typed in." : `${name} from their own post.`
    : line.source === "scanned"
      ? none ? "Read from the monitor on the iPhone without its splits." : `${name} read from the monitor on the iPhone.`
      : `A coach typed the ${timed ? "metres" : "time"}. Scan the monitor in the iPhone app to add the splits.`;
  return (
    <tr className="er-splits">
      <td colSpan={columns}>
        {!none && (
          <div className="er-split-tiles">
            {line.splits.map((split, i) => (
              <span key={i} className="er-split num">
                <span className="np-tile-label">{rules.splitLabels(line.splits.length, np.reps[0] ?? null)[i] ?? i + 1}</span>
                <span>{splitTenthsText(split)}</span>
              </span>
            ))}
          </div>
        )}
        <p className="np-meta">{source}</p>
      </td>
    </tr>
  );
}

export function ResultsTable({ np, page, rows, view, isOver, targetsKnown, counts }: {
  np: Notepad; page: NotebookPage;
  /** The rows to show, in erg order. */
  rows: readonly NotebookRow[];
  view: ResultsView; isOver: boolean; targetsKnown: boolean;
  /** The last column on a test day: its heading and each rower's switch. */
  counts?: { heading: ReactNode; cell: (rowerId: string) => ReactNode };
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const isTest = np.isTestPage;
  const many = np.reps.length > rules.summaryRepThreshold;
  const averages = !isTest && np.reps.length > 1;
  const timed = np.reps.some((p) => p?.kind === "time");
  const columns = 2 + np.reps.length + (isTest ? 2 : 0) + (averages ? (many ? 3 : 1) : 0) + (counts ? 1 : 0);
  const fadeOver = rules.fadeWindow(np.reps.length);
  const toggle = (id: string) => setOpen((o) => {
    const n = new Set(o);
    if (!n.delete(id)) n.add(id);
    return n;
  });

  const average = (splitMs: number | null, deltaMs: number | null) => (view === "target"
    ? <span className={tone(deltaMs)}>{deltaMs === null ? "–" : nb.deltaText(deltaMs)}</span>
    : <span className={splitMs === null ? "np-faint" : ""}>{splitMs === null ? "–" : splitTenthsText(splitMs)}</span>);
  const squad = nb.squadAverage(page);
  const squadResult = timed ? nb.squadMetres(page) : nb.squadTime(page);
  const squadBoxes = view === "target" ? nb.squadDeltas(page) : nb.squadSplits(page);

  return (
    <div className="np-card er-card">
      <div className="np-scroll er-scroll" role="group" aria-label="Results" tabIndex={0}>
        <table className="np-table er-table">
          <thead>
            <tr>
              <th scope="col" className="np-erg" aria-label="Erg">#</th>
              <th scope="col" className="np-name">Rower</th>
              {np.reps.map((_, rep) => (
                <th key={rep} scope="col" className={`num${np.selection?.rep === rep ? " np-col-on" : ""}`} aria-label={np.reps.length > 1 ? `Piece ${rep + 1}` : undefined}>
                  {np.reps.length > 1 ? rep + 1 : isTest ? (timed ? "Metres" : "Time") : view === "target" ? "Against target" : "Score"}
                </th>
              ))}
              {isTest && <><th scope="col">Split</th><th scope="col">Rate</th></>}
              {averages && <th scope="col">Average</th>}
              {averages && many && <><th scope="col">Best</th><th scope="col" title={`The last ${fadeOver} pieces against the first ${fadeOver}`}>Fade</th></>}
              {counts && <th scope="col" className="er-counts">{counts.heading}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const rower = np.rowers.find((r) => r.id === row.rowerId);
              if (!rower) return null;
              const line = isTest ? np.testLine(row.rowerId) : null;
              const sum = many ? rules.summary(row.splits) : null;
              const status = statusText(nb.statusOf(page, row, isOver));
              const target = isTest || np.reps[0] === null ? null : targetText(row, targetsKnown);
              const isOpen = open.has(row.rowerId) && line !== null && line.source !== "none";
              return (
                <Fragment key={row.rowerId}>
                  <tr>
                    <td className="np-erg num">{np.rowers.indexOf(rower) + 1}</td>
                    <th scope="row" className="np-name er-name">
                      <Link className="er-rower" to={links.rower(row.rowerId)} title={rower.name}>{rower.name}</Link>
                      {(target ?? status) !== null && (
                        <span className="er-sub num">
                          {target}{target !== null && status !== null && " · "}
                          {status !== null && <span className={status === "Absent" ? "np-warn" : undefined}>{status}</span>}
                        </span>
                      )}
                    </th>
                    {np.reps.map((_, rep) => <td key={rep}><Box np={np} row={row} rower={rower} rep={rep} view={view} isTest={isTest} /></td>)}
                    {line && (
                      <>
                        <td className="num">
                          {line.source === "none" ? <span className="np-faint">–</span> : (
                            <button type="button" className="cal-text-button er-open num" aria-expanded={isOpen} aria-label={`${rower.name}’s splits, ${line.split}`} onClick={() => toggle(row.rowerId)}>
                              {line.split} <span className={`np-chevron${isOpen ? " np-chevron-open" : ""}`} aria-hidden="true">›</span>
                            </button>
                          )}
                        </td>
                        <td className="num np-secondary">{line.rate || "–"}</td>
                      </>
                    )}
                    {averages && <td className="num er-average">{average(nb.rowAverage(row), nb.rowAverageDelta(row))}</td>}
                    {averages && sum && (
                      <>
                        <td className="num np-secondary">{sum.bestMs === null ? "–" : splitTenthsText(sum.bestMs)}</td>
                        <td className={`num ${(sum.fadeMs ?? 0) >= rules.fadeWarningMs ? "np-warn" : "np-secondary"}`}>{sum.fadeMs === null ? "–" : rules.fadeText(sum.fadeMs)}</td>
                      </>
                    )}
                    {counts && <td className="er-counts">{counts.cell(row.rowerId)}</td>}
                  </tr>
                  {isOpen && <SplitsRow np={np} rowerId={row.rowerId} columns={columns} />}
                </Fragment>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={columns} className="np-meta er-none">Nobody to show.</td></tr>}
          </tbody>
          <tfoot>
            <tr>
              <td className="np-erg" />
              <th scope="row" className="np-name">Squad average</th>
              {isTest
                ? <td className="num">{squadResult === null ? "–" : timed ? rules.grouped(squadResult) : splitTenthsText(squadResult)}</td>
                : squadBoxes.map((v, rep) => (
                  <td key={rep} className={`num${v === null ? " np-faint" : view === "target" ? ` ${tone(v)}` : ""}`}>{v === null ? "–" : view === "target" ? nb.deltaText(v) : splitTenthsText(v)}</td>
                ))}
              {isTest && <><td className="num">{squad === null ? "–" : splitTenthsText(squad)}</td><td /></>}
              {averages && <td className="num er-average">{average(squad, nb.squadAverageDelta(page))}</td>}
              {averages && many && <><td /><td /></>}
              {counts && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="np-legend np-meta">
        <span className="er-key"><Mark kind="posted" /> from their own post</span>
        <span className="er-key"><Mark kind="noted" /> typed by a coach</span>
        {view === "target" && <span>− faster, + slower</span>}
        {!isTest && timed && view === "splits" && <span>metres, split /500m under</span>}
      </p>
    </div>
  );
}
