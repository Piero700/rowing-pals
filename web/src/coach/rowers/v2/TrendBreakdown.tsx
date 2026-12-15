import type { CompareRow } from "../../compare/compareModel";
import { predictionOn } from "../../compare/compareModel";
import { changeText, improvedBreakdown, improvedTone, type Period } from "../../compare/compareRules";
import type { SquadPredictions } from "../../predictions/computePredictions";
import type { RosterData } from "../../predictions/rosterData";
import { dayMonth } from "../dayMonth";
import { PredictionExplainer } from "./PredictionExplainer";

/** Where a rower's 2k trend came from: each distance or time rowed early in the period against late in it, and what the
 *  prediction behind it is made from. */
export function TrendBreakdown({ row, period, predictions, data }: { row: CompareRow; period: Period; predictions: SquadPredictions; data: RosterData }) {
  const lines = improvedBreakdown(row.history, period);
  const prediction = predictionOn(predictions, row.id, period.to);
  return (
    <div className="cmp-breakdown" id={`cmp-breakdown-${row.id}`}>
      <p className="cmp-breakdown-title">{`Where ${row.firstName}’s 2k trend came from: best split early in the period against late in it`}</p>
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
          postIds={new Set(data.sessions.filter((s) => s.user_id === row.id).map((s) => s.id))} />
      )}
    </div>
  );
}
