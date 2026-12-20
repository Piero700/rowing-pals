import { Fragment, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { links } from "../../calendar/calendarLinks";
import { changeText, improvedTone } from "../../compare/compareRules";
import { attendancePercent } from "../../rules/coachingRules";
import { ROWING_SIDE_LABELS } from "../../rules/calendarTypes";
import { GROUP_NAMES, type RowerGroup } from "../../rules/rowerGroup";
import { useFilterPath } from "../../shared/useCoachFilter";
import { kmText, missingText } from "../../shared/display";
import { NEEDS } from "../../tokens";
import { brStatus, contactStatus, testStatus, type StatusText } from "../../safety/safetyRules";
import { attendedText, headingOf, owesText, sorts, type RosterColumn, type RosterRow } from "./rosterTable";
import { Sparkline } from "./Sparkline";
import "../../safety/safety.css";

export type RosterSortState = { by: RosterColumn; dir: "asc" | "desc" };

const GROUP_TAGS: Record<RowerGroup, string | null> = { seniorMen: "SM", seniorWomen: "SW", noviceMen: "NM", noviceWomen: "NW", notSet: null };

export interface RosterTableProps {
  rows: readonly RosterRow[];
  columns: readonly RosterColumn[];
  sort: RosterSortState;
  onSort: (column: RosterColumn) => void;
  selectedId: string | null;
  ticked: ReadonlySet<string>;
  onTick: (id: string) => void;
  /** How headings name the period: "4 wks". */
  periodName: string;
  /** Predictions are still being worked out: their cells say "…". */
  pending: boolean;
  /** They couldn't be worked out: their cells say "Not loaded", never that nothing was recorded. */
  failed: boolean;
  /** The rower whose 2k trend is open, and what it opens to. */
  openTrend: string | null;
  onTrend: (id: string) => void;
  breakdown: (row: RosterRow) => ReactNode;
  attendanceLoaded: boolean;
  answersLoaded: boolean;
}

const faint = (text: string) => <span className="cmp-faint">{text}</span>;

/** A safety cell: Not done and Missing stand out, Not needed yet is faint, a ✓ is green. */
function statusCell(s: StatusText): ReactNode {
  if (s.tone === "faint") return faint(s.text);
  if (s.tone === "ok") return <span className="sf-tone-ok" title="Added"><span aria-hidden="true">✓</span><span className="coach-visually-hidden">Added</span></span>;
  return <span className={`sf-tone-${s.tone}`}>{s.text}</span>;
}

/** Why a rower who isn't a cox has no figure from their erg: no posts yet, or posts but nothing to show. */
const unknown = (row: RosterRow) => faint(row.hasErgPosts ? missingText("notRecorded") : missingText("none", "erg posts"));

function cell(r: RosterRow, column: RosterColumn, p: RosterTableProps, keep: (path: string) => string): ReactNode {
  switch (column) {
    case "name":
      return r.name;
    case "side":
      return r.side === null ? faint(missingText("na")) : ROWING_SIDE_LABELS[r.side];
    case "twoK":
      if (r.isCox) return faint(missingText("na"));
      if (p.pending) return <span aria-busy="true">…</span>;
      if (p.failed) return faint(missingText("notLoaded"));
      if (r.twoKText !== null) {
        return <>{r.twoKText}{r.twoKRange && <span className="rt-range"> {r.twoKRange}</span>}{r.twoKIsTest && <span className="cmp-tag">Test</span>}</>;
      }
      return r.hasErgPosts ? unknown(r) : <Link className="cmp-add-test" to={keep(links.newTestScore(r.id))}>Add a test score</Link>;
    case "line":
      return r.isCox ? faint(missingText("na")) : p.pending ? <span aria-busy="true">…</span> : p.failed ? faint(missingText("notLoaded")) : <Sparkline points={r.line} />;
    case "trend": {
      if (r.isCox) return faint(missingText("na"));
      if (p.pending) return <span aria-busy="true">…</span>;
      if (p.failed) return faint(missingText("notLoaded"));
      if (r.improved === null) return unknown(r);
      const text = changeText(r.improved);
      return (
        <button type="button" className={`cmp-improved num cmp-tone-${improvedTone(r.improved)}`} aria-expanded={p.openTrend === r.id}
          aria-controls={`cmp-breakdown-${r.id}`} aria-label={`${r.name}’s 2k trend, ${text}: show where it came from`} onClick={() => p.onTrend(r.id)}>
          {text}
        </button>
      );
    }
    case "attended": {
      if (!p.attendanceLoaded) return faint(missingText("notLoaded"));
      const percent = attendancePercent(r.attendance);
      if (percent === null) return faint(attendedText(r.attendance));
      return <span className={percent < NEEDS.attendanceBelow * 100 ? "cmp-att cmp-att-low" : "cmp-att"}>{attendedText(r.attendance)}</span>;
    }
    case "ergKm":
      return r.hasErgPosts || r.volumeM > 0 ? kmText(r.volumeM) : faint(missingText("none", "erg posts"));
    case "answered":
      return !p.answersLoaded ? faint(missingText("notLoaded")) : r.answered === null ? faint(missingText("na")) : `${r.answered.answered} of ${r.answered.of}`;
    case "brNumber":
      return r.safety ? statusCell(brStatus(r.safety.details.brNumber, r.safety.rule.needsBrToRace)) : faint(missingText("notLoaded"));
    case "swimTest":
      return r.safety ? statusCell(testStatus(r.safety.details.swimTestOn, r.safety.rule.needsSwimTest)) : faint(missingText("notLoaded"));
    case "capsizeDrill":
      return r.safety ? statusCell(testStatus(r.safety.details.capsizeDrillOn, r.safety.rule.needsCapsizeDrill)) : faint(missingText("notLoaded"));
    case "contact":
      return r.safety ? statusCell(contactStatus(r.safety.details, r.safety.rule.needsContact)) : faint(missingText("notLoaded"));
    case "owes":
      return owesText(r.owesP) ?? faint(missingText("na"));
  }
}

/** The Rowers table (decision 130): a tick to compare or crew with, a heading that sorts and stays in view, and a row
 *  that opens its rower in the panel. Clicking a 2k trend opens where it came from. */
export function RosterTable(props: RosterTableProps) {
  const { rows, columns, sort, onSort, selectedId, ticked, onTick, periodName, openTrend, breakdown } = props;
  const navigate = useNavigate();
  const keep = useFilterPath();
  return (
    <div className="cmp-card cmp-table-scroll rt-scroll">
      <table className="cmp-table rt-table">
        <thead>
          <tr>
            <th scope="col" className="cmp-tick-cell"><span className="coach-visually-hidden">Compare</span></th>
            {columns.map((c) => {
              const on = sort.by === c;
              const [title, when] = headingOf(c, periodName).split(" · ");
              const heading = (
                <>
                  {title}<span aria-hidden="true">{on ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}</span>
                  {when && <><span className="coach-visually-hidden"> · </span><span className="rt-when">{when}</span></>}
                </>
              );
              return (
                <th key={c} scope="col" className={c === "name" ? "cmp-th cmp-th-name rt-col-name" : `cmp-th rt-col-${c}`}
                  aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                  {sorts(c) ? <button type="button" className="cmp-sort" onClick={() => onSort(c)}>{heading}</button> : <span className="rt-heading">{heading}</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const selected = r.id === selectedId;
            const on = ticked.has(r.id);
            const tag = GROUP_TAGS[r.group];
            return (
              <Fragment key={r.id}>
                <tr className={`cmp-row rt-row${selected ? " rt-row-selected" : ""}${on ? " cmp-row-ticked" : ""}`} aria-current={selected ? "true" : undefined}
                  onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button, input, label")) navigate(keep(links.rower(r.id))); }}>
                  <td className="cmp-tick-cell">
                    <label className="cmp-tick-label">
                      <input type="checkbox" className="cmp-tick" checked={on} onChange={() => onTick(r.id)} aria-label={`Compare ${r.name}`} />
                    </label>
                  </td>
                  <th scope="row" className="cmp-name-cell rt-col-name">
                    <Link className="cmp-name" to={keep(links.rower(r.id))} title={r.name}>{r.name}</Link>
                    {tag && <abbr className="rt-group" title={GROUP_NAMES[r.group]}>{tag}</abbr>}
                    {r.isCox && <span className="cmp-tag rt-cox">Cox</span>}
                  </th>
                  {columns.filter((c) => c !== "name").map((c) => <td key={c} className={`cmp-td num rt-col-${c}`}>{cell(r, c, props, keep)}</td>)}
                </tr>
                {openTrend === r.id && columns.includes("trend") && r.improved !== null && !props.pending && (
                  <tr className="cmp-breakdown-row"><td colSpan={columns.length + 1}>{breakdown(r)}</td></tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
