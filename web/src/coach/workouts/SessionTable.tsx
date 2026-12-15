import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { dayLabel, time } from "../rules/calendarRules";
import { deltaText, isTestPage } from "../rules/notebookRules";
import { splitTenthsText, whenText } from "../rules/workoutRules";
import { tone } from "./ResultsTable";
import type { SessionRow } from "./sessionList";

const whenOf = (r: SessionRow) => (r.workout ? whenText(r.workout) : r.practice ? `${dayLabel(r.practice.startsAt)} · ${time(r.practice.startsAt)}` : "");
const linkOf = (r: SessionRow) => {
  if (r.practice) return links.session(r.practice.id);
  return r.workout?.practiceId ? links.session(r.workout.practiceId, "results") : links.workout(r.id);
};

/** "1:44.2 · out · –": a rower's own pieces. */
function piecesText(r: SessionRow): string {
  if (!r.line || isTestPage(r.line.page)) return "–";
  const { splits, satOut } = r.line.row;
  if (splits.every((x) => x === null) && !satOut.includes(true)) return "–";
  return splits.map((s, i) => (s !== null ? splitTenthsText(s) : satOut[i] ? "out" : "–")).join(" · ");
}

/** One section of Sessions & results. With a rower chosen the numbers are theirs. */
export function SessionTable({ label, rows, rowerName, coachName, selectedId }: {
  label: string; rows: readonly SessionRow[]; rowerName: string | null; coachName: (id: string) => string; selectedId: string | null;
}) {
  return (
    <div className="np-scroll sl-scroll">
      <table className="sl-table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col" className="sl-session">Session</th>
            {rowerName === null && <th scope="col" className="sl-wide sl-words sl-for">For</th>}
            {rowerName === null && <th scope="col" className="sl-done">Done</th>}
            <th scope="col" className="sl-average">{rowerName === null ? "Squad average" : "Their average"}</th>
            <th scope="col" className="sl-target">vs target</th>
            {rowerName !== null && <th scope="col" className="sl-wide sl-words sl-pieces">Pieces</th>}
            <th scope="col" className="sl-wide sl-words sl-noted">Noted by</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.kind}-${r.id}`} className={r.id === selectedId ? "sl-row-open" : undefined}>
              <th scope="row" className="sl-session">
                <Link to={linkOf(r)} className="sl-link num">{r.title}</Link>
                <span className="er-sub num">{r.isToday ? "Today · " : ""}{whenOf(r)}{r.isTest ? " · Test" : r.kind === "gym" ? " · Gym" : ""}</span>
              </th>
              {rowerName === null && <td className="sl-wide sl-words" title={r.who}>{r.who}</td>}
              {rowerName === null && <td className="num">{r.done ? `${r.done.count} of ${r.done.of}` : "–"}</td>}
              <td className="num">{r.average ?? "–"}</td>
              <td className={`num ${tone(r.deltaMs)}`}>{r.deltaMs === null ? "–" : deltaText(r.deltaMs)}</td>
              {rowerName !== null && <td className="num sl-wide sl-words" title={piecesText(r)}>{piecesText(r)}</td>}
              <td className="sl-wide sl-words">{r.notedBy.length === 0 ? "–" : r.notedBy.map(coachName).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
