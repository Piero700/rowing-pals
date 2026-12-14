// The notepad's Scores block (NotepadScoresCard, NotepadSummaryCard, NotepadTestCard; decision 96, NP1, NP3): a box per rep;
// Summary for a workout with many pieces; Time · Split · Rate for a test. A box shows the coach's score, else the rower's own
// post (with a dot), "out" for sat out, or "–". Choosing a box opens the entry bar. No camera on the web: scanning a monitor
// stays in the iPhone app, and what a coach scans there shows here.
import { useEffect, useState } from "react";
import * as rules from "../rules/notepadRules";
import type { Cell, Spot } from "../rules/notepadRules";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { splitTenthsText } from "../rules/workoutRules";
import { useVersion } from "../version/VersionContext";
import type { Notepad, NotepadRower, TestLine } from "./useNotepad";

const sameSpot = (a: Spot | null, b: Spot) => a !== null && a.rowerId === b.rowerId && a.rep === b.rep;

function PostedDot() {
  return <span className="np-dot" aria-hidden="true" />;
}

/** The selected box shows what's being typed as soon as it reads as a split. */
function shownCell(np: Notepad, spot: Spot): Cell {
  if (sameSpot(np.selection, spot) && np.hasTyped && np.typedEntry) return { kind: "noted", splitMs: np.typedEntry.splitMs };
  return np.cellAt(spot);
}

const cellText = (c: Cell) => (c.kind === "empty" ? "–" : c.kind === "satOut" ? "out" : splitTenthsText(c.splitMs));

function cellLabel(np: Notepad, c: Cell, rower: NotepadRower, rep: number): string {
  const place = np.reps.length > 1 ? `${rower.name}, piece ${rep + 1}` : rower.name;
  if (c.kind === "empty") return `${place}: empty`;
  if (c.kind === "posted") return `${place}: ${splitTenthsText(c.splitMs)}, from their own post`;
  if (c.kind === "noted") return `${place}: ${splitTenthsText(c.splitMs)}`;
  return `${place}: sat out`;
}

/** One box: a timed piece shows its metres with the split under them. */
function Box({ np, spot, rower }: { np: Notepad; spot: Spot; rower: NotepadRower }) {
  const selected = sameSpot(np.selection, spot);
  const shown = shownCell(np, spot);
  const piece = np.reps[spot.rep] ?? null;
  let metres: number | null = null;
  if (piece?.kind === "time" && (shown.kind === "posted" || shown.kind === "noted")) {
    metres = selected && np.hasTyped ? (np.typedEntry?.distanceM ?? rules.metresAt(shown.splitMs, piece)) : np.metresAtSpot(spot);
  }
  const hasValue = shown.kind === "posted" || shown.kind === "noted";
  return (
    <button
      type="button" className={`np-box num${selected ? " np-selected" : ""}${hasValue ? "" : " np-faint"}`}
      aria-pressed={selected} aria-label={cellLabel(np, shown, rower, spot.rep)} data-spot={rules.spotKey(spot)} onClick={() => np.select(spot)}
    >
      {shown.kind === "posted" && <PostedDot />}
      {metres !== null ? (
        <span className="np-box-stack">
          <span>{rules.grouped(metres)}</span>
          <span className="np-box-sub">{cellText(shown)}</span>
        </span>
      ) : cellText(shown)}
    </button>
  );
}

/** The new version's empty state: no box on the page has a score yet. Add scores opens the first box. */
function EmptySession({ np }: { np: Notepad }) {
  const isNew = useVersion().version === "new";
  const workoutId = np.workout?.id ?? null;
  const first = np.rowers[0] ? { rowerId: np.rowers[0].id, rep: 0 } : null;
  const empty = np.rowers.length > 0 && np.rowers.every((r) => np.reps.every((_, rep) => np.cellAt({ rowerId: r.id, rep }).kind === "empty"));
  if (!isNew || !empty || workoutId === null) return null;
  return (
    <div className="np-pad np-empty-state">
      <p className="np-meta">No scores yet for this session</p>
      <Link className="cal-pill-button" to={links.notepad(workoutId)} onClick={() => first && np.select(first)}>Add scores</Link>
    </div>
  );
}

/** A box per rep, one row per rower in erg order; the boxes scroll sideways when there are more than fit, names stay put. */
export function ScoresTable({ np, everyPiece = false }: { np: Notepad; everyPiece?: boolean }) {
  const timed = np.reps.some((p) => p?.kind === "time");
  return (
    <div className="np-card">
      <EmptySession np={np} />
      {!everyPiece && (
        <div className="np-card-head">
          <h2 className="np-card-title">Scores</h2>
          <span className="np-meta">{timed ? "metres · split /500m" : "split /500m"}</span>
        </div>
      )}
      {np.rowers.length === 0 ? (
        <p className="np-meta np-pad">Nobody is in this workout yet.</p>
      ) : (
        <>
          <div className="np-scroll" role="group" aria-label="Scores" tabIndex={0}>
            <table className="np-table">
              <thead>
                <tr>
                  <th scope="col" className="np-erg">#</th>
                  <th scope="col" className="np-name">Rower</th>
                  {np.reps.map((_, rep) => (
                    <th key={rep} scope="col" className={`num${np.selection?.rep === rep ? " np-col-on" : ""}`}>
                      {np.reps.length > 1 ? rep + 1 : "Score"}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {np.rowers.map((rower, index) => (
                  <tr key={rower.id}>
                    <td className="np-erg num">{index + 1}</td>
                    <th scope="row" className="np-name" title={rower.name}>{rower.shortName}</th>
                    {np.reps.map((_, rep) => (
                      <td key={rep}><Box np={np} spot={{ rowerId: rower.id, rep }} rower={rower} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="np-legend np-meta">
            {everyPiece
              ? `Scroll sideways for pieces 1–${np.reps.length}. Names stay put.`
              : <><PostedDot /> from their own post · choose a box to type · scores scanned on the iPhone show here</>}
          </p>
        </>
      )}
    </div>
  );
}

/** Summary: one line per rower — pieces done, average and best split, and fade. A name opens every piece as tiles. */
export function SummaryTable({ np }: { np: Notepad }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  // A box picked by Next on a closed row opens it, so the coach sees where they are.
  const selectedRower = np.selection?.rowerId ?? null;
  useEffect(() => {
    if (selectedRower) setOpen((o) => (o.has(selectedRower) ? o : new Set(o).add(selectedRower)));
  }, [selectedRower]);
  const fadeOver = rules.fadeWindow(np.reps.length);
  const count = fadeOver === 5 ? "five" : String(fadeOver);
  const toggle = (id: string) => setOpen((o) => {
    const n = new Set(o);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  return (
    <div className="np-card">
      <div className="np-sum-row np-sum-head np-meta" aria-hidden="true">
        <span>Rower</span><span>Done</span><span>Avg</span><span>Best</span><span>Fade</span>
      </div>
      <ul className="np-list">
        {np.rowers.map((rower) => {
          const s = np.summaryOf(rower.id);
          const isOpen = open.has(rower.id);
          return (
            <li key={rower.id} className="np-sum-item">
              <div className="np-sum-row num">
                <button type="button" className="np-name-button" aria-expanded={isOpen} onClick={() => toggle(rower.id)}>
                  <span className={`np-chevron${isOpen ? " np-chevron-open" : ""}`} aria-hidden="true">›</span>
                  {rower.shortName}
                </button>
                <span aria-label="Done">{`${s.done}/${s.total}`}</span>
                <span aria-label="Average">{s.averageMs === null ? "–" : splitTenthsText(s.averageMs)}</span>
                <span aria-label="Best" className="np-secondary">{s.bestMs === null ? "–" : splitTenthsText(s.bestMs)}</span>
                <span aria-label="Fade" className={(s.fadeMs ?? 0) >= rules.fadeWarningMs ? "np-warn" : "np-secondary"}>
                  {s.fadeMs === null ? "–" : rules.fadeText(s.fadeMs)}
                </span>
              </div>
              {isOpen && (
                <div className="np-tiles">
                  {np.reps.map((_, rep) => <Tile key={rep} np={np} spot={{ rowerId: rower.id, rep }} rower={rower} />)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="np-legend np-meta">{`Splits /500m. Fade is the last ${count} pieces against the first ${count}. Choose a name for every piece.`}</p>
    </div>
  );
}

function Tile({ np, spot, rower }: { np: Notepad; spot: Spot; rower: NotepadRower }) {
  const c = np.cellAt(spot);
  const metres = np.metresAtSpot(spot);
  const value = metres !== null ? rules.grouped(metres) : cellText(c);
  const selected = sameSpot(np.selection, spot);
  return (
    <button
      type="button" className={`np-tile num${selected ? " np-selected" : ""}`} aria-pressed={selected}
      aria-label={`${rower.name}, piece ${spot.rep + 1}: ${value === "–" ? "empty" : value}`} data-spot={rules.spotKey(spot)} onClick={() => np.select(spot)}
    >
      <span className="np-tile-label">{spot.rep + 1}</span>
      <span className={np.splitAt(spot) === null ? "np-faint" : ""}>{c.kind === "posted" && <PostedDot />}{value}</span>
    </button>
  );
}

/** "500m splits" for a piece split every 500m (a 2k's four), "splits" otherwise. */
function splitsName(np: Notepad, count: number): string {
  const piece = np.reps[0] ?? null;
  if (!piece || piece.kind !== "distance" || count === 0 || Math.trunc(piece.value / count) !== 500) return "splits";
  return "500m splits";
}

function sourceText(np: Notepad, line: TestLine, timed: boolean): string {
  const splits = splitsName(np, line.splits.length);
  const capital = splits.charAt(0).toUpperCase() + splits.slice(1);
  if (line.source === "post") {
    return line.splits.length === 0
      ? "Their post doesn’t have 500m splits: it was posted before they were kept, or typed in."
      : `${capital} from their own post.`;
  }
  if (line.source === "scanned") {
    return line.splits.length === 0
      ? "Read from the monitor on the iPhone without its splits. Scan the screen that lists them to add them."
      : `${capital} read from the monitor on the iPhone. The photo wasn’t kept.`;
  }
  if (line.source === "typed") {
    return timed
      ? "You typed the metres. Scan the monitor in the iPhone app to add the splits."
      : "You typed the time. Scan the monitor in the iPhone app to add 500m splits.";
  }
  return "";
}

/** A test: one line per rower — Time (metres for a timed test), Split and Rate. A name opens the 500m splits. */
export function TestTable({ np }: { np: Notepad }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const piece = np.reps[0] ?? null;
  const timed = piece?.kind === "time";
  return (
    <div className="np-card">
      <div className="np-test-row np-sum-head np-meta" aria-hidden="true">
        <span>Rower</span><span>{timed ? "Metres" : "Time"}</span><span>Split</span><span>Rate</span>
      </div>
      <ul className="np-list">
        {np.rowers.map((rower) => {
          const line = np.testLine(rower.id);
          const spot = { rowerId: rower.id, rep: 0 };
          const selected = sameSpot(np.selection, spot);
          const canOpen = line.source !== "none";
          const isOpen = open.has(rower.id) && canOpen;
          let shown = line.result;
          if (selected && np.hasTyped && np.typedEntry) {
            const e = np.typedEntry;
            shown = timed ? (e.distanceM === null ? line.result : rules.grouped(e.distanceM))
              : splitTenthsText(e.timeMs ?? rules.timeAt(e.splitMs, piece) ?? e.splitMs);
          }
          return (
            <li key={rower.id} className="np-sum-item">
              <div className="np-test-row num">
                <button
                  type="button" className="np-name-button" aria-expanded={canOpen ? isOpen : undefined}
                  onClick={() => (canOpen ? setOpen((o) => { const n = new Set(o); if (n.has(rower.id)) n.delete(rower.id); else n.add(rower.id); return n; }) : np.select(spot))}
                >
                  <span className={`np-chevron${isOpen ? " np-chevron-open" : ""}${canOpen ? "" : " np-faint"}`} aria-hidden="true">›</span>
                  {rower.name}
                </button>
                <button
                  type="button" className={`np-box num${selected ? " np-selected" : ""}${line.source === "none" && !selected ? " np-faint" : ""}`}
                  aria-pressed={selected} aria-label={`${rower.name}: ${line.source === "none" ? "no result" : line.result}`} data-spot={rules.spotKey(spot)} onClick={() => np.select(spot)}
                >
                  {line.isPosted && <PostedDot />}{shown}
                </button>
                <span className="np-secondary">{line.split}</span>
                <span className="np-secondary">{line.rate}</span>
              </div>
              {isOpen && (
                <div className="np-test-detail">
                  {line.splits.length > 0 && (
                    <div className="np-tiles">
                      {line.splits.map((split, i) => (
                        <span key={i} className="np-tile np-tile-static num">
                          <span className="np-tile-label">{rules.splitLabels(line.splits.length, piece)[i] ?? i + 1}</span>
                          <span>{splitTenthsText(split)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="np-meta">{sourceText(np, line, timed)}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="np-legend np-meta">
        <PostedDot /> {`from their own post. The club’s ${np.test?.label ?? "test"} board only takes rowers’ own posts; numbers you scan or type stay on this page.`}
      </p>
    </div>
  );
}
