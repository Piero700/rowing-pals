import { Link, useNavigate } from "react-router-dom";
import { links } from "../../calendar/calendarLinks";
import { changeText } from "../../compare/compareRules";
import { durationMsText } from "../../rules/coachingRules";
import { ROWING_SIDE_LABELS } from "../../rules/calendarTypes";
import { GROUP_NAMES } from "../../rules/rowerGroup";
import { useFilterPath } from "../../shared/useCoachFilter";
import { kmText, missingText, partsText } from "../../shared/display";
import { ROSTER_COLUMNS, ROSTER_HEADINGS, type RosterColumn, type RosterRow } from "./rosterTable";

export type RosterSortState = { by: RosterColumn; dir: "asc" | "desc" };

const sideText = (side: RosterRow["side"]) => (side === null ? missingText("na") : ROWING_SIDE_LABELS[side]);

/** Why a non-cox rower has no predicted 2k or change: no erg posts yet, or posts but nothing to show. */
const unknown = (row: RosterRow) => (row.hasErgPosts ? missingText("notRecorded") : missingText("none", "erg posts"));

/** A cell that says something in words ("No erg posts yet", "Senior women") may wrap; figures stay on one line. */
const WORDS = /\p{L}{3,}\s+\p{L}/u;

/** What each column's cell says for a row. */
function cellText(row: RosterRow, column: RosterColumn, answersLoaded: boolean): string {
  switch (column) {
    case "name":
      return row.name;
    case "group":
      return GROUP_NAMES[row.group];
    case "side":
      return sideText(row.side);
    case "predicted2k":
      return row.cox ? missingText("na") : row.predicted2kMs !== null ? durationMsText(row.predicted2kMs) : unknown(row);
    case "change":
      return row.cox ? missingText("na") : row.changeSeconds !== null ? changeText(row.changeSeconds) : unknown(row);
    case "attendance":
      return partsText(row.attendance.attended, row.attendance.set);
    case "ergKm":
      return row.hasErgPosts ? kmText(row.ergM) : missingText("none", "erg posts");
    case "answered":
      return !answersLoaded ? missingText("notLoaded") : row.answered === null ? missingText("na") : `${row.answered.answered} of ${row.answered.of}`;
  }
}

/** The Rowers table: a sortable heading is a button; a row's name opens that rower in the panel. */
export function RosterTable(
  { rows, sort, onSort, selectedId, answersLoaded = true }: { rows: readonly RosterRow[]; sort: RosterSortState; onSort: (column: RosterColumn) => void; selectedId: string | null; answersLoaded?: boolean },
) {
  const navigate = useNavigate();
  const keep = useFilterPath();
  return (
    <div className="cmp-card cmp-table-scroll">
      <table className="cmp-table rt-table">
        <thead>
          <tr>
            {ROSTER_COLUMNS.map((c) => {
              const on = sort.by === c;
              return (
                <th key={c} scope="col" className={c === "name" ? `cmp-th cmp-th-name rt-col-${c}` : `cmp-th rt-col-${c}`}
                  aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                  <button type="button" className="cmp-sort" onClick={() => onSort(c)}>
                    {ROSTER_HEADINGS[c]}
                    <span aria-hidden="true">{on ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}</span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const selected = r.id === selectedId;
            return (
              <tr key={r.id} className={selected ? "cmp-row rt-row rt-row-selected" : "cmp-row rt-row"} aria-current={selected ? "true" : undefined}
                onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) navigate(keep(links.rower(r.id))); }}>
                <th scope="row" className="cmp-name-cell rt-col-name">
                  <Link className="cmp-name" to={keep(links.rower(r.id))} title={r.name}>{r.name}</Link>
                  {r.cox && <span className="cmp-tag">Cox</span>}
                </th>
                {ROSTER_COLUMNS.slice(1).map((c) => {
                  const text = cellText(r, c, answersLoaded);
                  return <td key={c} title={text} className={WORDS.test(text) ? `cmp-td num rt-words rt-col-${c}` : `cmp-td num rt-col-${c}`}>{text}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
