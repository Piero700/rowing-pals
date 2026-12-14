import { Link } from "react-router-dom";
import { links } from "../../calendar/calendarLinks";
import { changeText } from "../../compare/compareRules";
import { durationMsText } from "../../rules/coachingRules";
import { GROUP_NAMES } from "../../rules/rowerGroup";
import { kmText, missingText, partsText } from "../../shared/display";
import { ROSTER_COLUMNS, ROSTER_HEADINGS, type RosterColumn, type RosterRow } from "./rosterTable";

export type RosterSortState = { by: RosterColumn; dir: "asc" | "desc" };

const sideText = (side: string | null) => (side === null ? missingText("na") : side.charAt(0).toUpperCase() + side.slice(1));

/** What each column's cell says for a row. */
function cellText(row: RosterRow, column: RosterColumn): string {
  switch (column) {
    case "name":
      return row.name;
    case "group":
      return GROUP_NAMES[row.group];
    case "side":
      return sideText(row.side);
    case "predicted2k":
      return row.cox || row.predicted2kMs === null ? missingText("na") : durationMsText(row.predicted2kMs);
    case "change":
      return row.cox || row.changeSeconds === null ? missingText("na") : changeText(row.changeSeconds);
    case "attendance":
      return partsText(row.attendance.attended, row.attendance.set);
    case "ergKm":
      return row.hasErgPosts ? kmText(row.ergM) : missingText("none", "erg posts");
    case "answered":
      return row.answered === null ? missingText("na") : row.answered ? "Yes" : "No";
  }
}

/** The Rowers table (new version): a sortable heading is a button; a row's name opens that rower in the panel. */
export function RosterTable(
  { rows, sort, onSort, selectedId }: { rows: readonly RosterRow[]; sort: RosterSortState; onSort: (column: RosterColumn) => void; selectedId: string | null },
) {
  return (
    <div className="cmp-card cmp-table-scroll">
      <table className="cmp-table rt-table">
        <thead>
          <tr>
            {ROSTER_COLUMNS.map((c) => {
              const on = sort.by === c;
              return (
                <th key={c} scope="col" className={c === "name" ? "cmp-th cmp-th-name" : "cmp-th"}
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
              <tr key={r.id} className={selected ? "cmp-row rt-row rt-row-selected" : "cmp-row rt-row"} aria-current={selected ? "true" : undefined}>
                <th scope="row" className="cmp-name-cell">
                  <Link className="cmp-name" to={links.rower(r.id)}>{r.name}</Link>
                  {r.cox && <span className="cmp-tag">Cox</span>}
                </th>
                {ROSTER_COLUMNS.slice(1).map((c) => (
                  <td key={c} className="cmp-td num">{cellText(r, c)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
