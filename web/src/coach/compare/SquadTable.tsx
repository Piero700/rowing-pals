import { Fragment } from "react";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { durationMsText } from "../rules/coachingRules";
import type { RosterData } from "../predictions/rosterData";
import { dayMonth } from "../rowers/dayMonth";
import { PredictionExplainer } from "../rowers/v2/PredictionExplainer";
import type { SquadPredictions } from "../predictions/computePredictions";
import { NEEDS } from "../tokens";
import { useVersion } from "../version/VersionContext";
import { PENDING, SORT_COLUMNS, measureText, predictionOn, type CompareRow, type SortKey } from "./compareModel";
import { changeText, improvedBreakdown, improvedTone, type Period } from "./compareRules";

export interface SortState {
  key: SortKey;
  ascending: boolean;
}

/** Where a rower's Improved came from: each distance or time rowed early in the period against late in it. */
function Breakdown({ row, period, predictions, data }: { row: CompareRow; period: Period; predictions?: SquadPredictions; data?: RosterData }) {
  const lines = improvedBreakdown(row.history, period);
  // The new version says what the prediction behind Improved is made from.
  const prediction = useVersion().version === "new" && predictions ? predictionOn(predictions, row.id, period.to) : null;
  return (
    <div className="cmp-breakdown" id={`cmp-breakdown-${row.id}`}>
      <p className="cmp-breakdown-title">{`Where ${row.firstName}’s Improved came from: best split early in the period against late in it`}</p>
      {lines.length === 0 ? (
        <p className="cal-note">No distance or time was rowed in both halves of the period. The prediction still learns from every piece.</p>
      ) : (
        <ul className="cmp-breakdown-list">
          {lines.map((l) => (
            <li key={l.label}>
              <span className="num">{l.label}</span>
              <span className={`num cmp-tone-${improvedTone(l.change)}`}>{changeText(l.change)}</span>
            </li>
          ))}
        </ul>
      )}
      {prediction && (
        <PredictionExplainer prediction={prediction} history={row.history} today={period.to} rowerId={row.id} prefix={`On ${dayMonth(period.to)}: `}
          postIds={new Set((data?.sessions ?? []).filter((s) => s.user_id === row.id).map((s) => s.id))} />
      )}
    </div>
  );
}

/**
 * The squad table (the V3 board): one row per rower, a tick to compare or crew them, and their 2k, Improved,
 * attendance, volume and latest set workout. Every heading sorts (again to turn it round). Tapping a rower's Improved
 * opens where it came from.
 */
export function SquadTable(
  { rows, sort, onSort, ticked, onTick, openImproved, onImproved, period, setWorkoutHeading, predictions, data }:
  {
    rows: readonly CompareRow[];
    sort: SortState;
    onSort: (key: SortKey) => void;
    ticked: ReadonlySet<string>;
    onTick: (id: string) => void;
    openImproved: string | null;
    onImproved: (id: string) => void;
    period: Period;
    setWorkoutHeading: string;
    /** Only the new version reads them, for the line saying what a prediction is made from. */
    predictions?: SquadPredictions;
    /** The roster read, so a piece can link to its post. */
    data?: RosterData;
  },
) {
  const heading = (key: SortKey, label: string) => (key === "setWorkout" ? setWorkoutHeading : label);
  return (
    <div className="cmp-card cmp-table-scroll">
      <table className="cmp-table">
        <thead>
          <tr>
            <th scope="col" className="cmp-tick-cell"><span className="coach-visually-hidden">Tick</span></th>
            {SORT_COLUMNS.map((c) => {
              const on = sort.key === c.key;
              return (
                <th key={c.key} scope="col" className={c.key === "name" ? "cmp-th cmp-th-name" : "cmp-th"}
                  aria-sort={on ? (sort.ascending ? "ascending" : "descending") : "none"}>
                  <button type="button" className="cmp-sort" onClick={() => onSort(c.key)}>
                    {heading(c.key, c.label)}
                    <span aria-hidden="true">{on ? (sort.ascending ? " ↑" : " ↓") : ""}</span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const on = ticked.has(r.id);
            const open = openImproved === r.id;
            const low = r.attendancePercent !== null && r.attendancePercent < NEEDS.attendanceBelow * 100;
            return (
              <Fragment key={r.id}>
                <tr className={on ? "cmp-row cmp-row-ticked" : "cmp-row"}>
                  <td className="cmp-tick-cell">
                    <label className="cmp-tick-label">
                      <input type="checkbox" className="cmp-tick" checked={on} onChange={() => onTick(r.id)} aria-label={`Tick ${r.name}`} />
                    </label>
                  </td>
                  <th scope="row" className="cmp-name-cell">
                    <span className={`cmp-dot cmp-group-${r.group}`} aria-hidden="true" />
                    <Link className="cmp-name" to={links.rower(r.id)}>{r.name}</Link>
                  </th>
                  <td className="cmp-td">
                    <span className={r.twoKSeconds === null ? "num cmp-faint" : "num"} aria-busy={r.twoKText === PENDING}>{r.twoKText}</span>
                    {r.twoKIsTest && <span className="cmp-tag">Test</span>}
                    {r.offersTestScore && (
                      <Link className="cmp-add-test" to={links.newTestScore(r.id)}>Add a test score</Link>
                    )}
                  </td>
                  <td className="cmp-td">
                    {r.improved !== null ? (
                      <button type="button" className={`cmp-improved num cmp-tone-${improvedTone(r.improved)}`} aria-expanded={open}
                        aria-controls={`cmp-breakdown-${r.id}`} aria-label={`${r.name}’s Improved, ${r.improvedText}: show where it came from`}
                        onClick={() => onImproved(r.id)}>
                        {r.improvedText}
                      </button>
                    ) : (
                      <span className="num cmp-faint" aria-busy={r.improvedText === PENDING}>{r.improvedText}</span>
                    )}
                  </td>
                  <td className="cmp-td">
                    <span className={low ? "num cmp-att cmp-att-low" : "num cmp-att"}>{r.attendancePercent === null ? "—" : `${r.attendancePercent}%`}</span>
                  </td>
                  <td className="cmp-td num">{measureText(r, "volume")}</td>
                  <td className="cmp-td">
                    <span className={r.setWorkoutMs === null ? "num cmp-faint" : "num"}>{r.setWorkoutMs === null ? "—" : durationMsText(r.setWorkoutMs)}</span>
                    {r.setWorkoutPart && <span className="cmp-part num">{`${r.setWorkoutPart.rowed} of ${r.setWorkoutPart.total}`}</span>}
                  </td>
                </tr>
                {open && r.improved !== null && (
                  <tr className="cmp-breakdown-row">
                    <td colSpan={SORT_COLUMNS.length + 1}><Breakdown row={r} period={period} predictions={predictions} data={data} /></td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
