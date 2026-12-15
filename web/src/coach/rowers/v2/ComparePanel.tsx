import { Link } from "react-router-dom";
import { links } from "../../calendar/calendarLinks";
import type { CompareRow } from "../../compare/compareModel";
import { messageLink } from "../../needs/remind";
import { countText } from "../../shared/display";

/** Beside the chart: how to compare, and what to do with the rowers ticked. */
export function ComparePanel({ ticked, onClear }: { ticked: readonly CompareRow[]; onClear: () => void }) {
  if (ticked.length === 0) {
    return (
      <section className="cmp-card cmp-section rt-compare" aria-label="Compare rowers">
        <p className="cal-note">Tick rowers in the table to compare them. Each one’s line goes on this chart, named at its end.</p>
      </section>
    );
  }
  return (
    <section className="cmp-card cmp-section rt-compare" aria-label="Compare rowers">
      <p className="num"><strong>{`${countText(ticked.length, "rower")} ticked`}</strong></p>
      <p className="cal-note">{ticked.map((r) => r.name).join(", ")}</p>
      <div className="cmp-actions">
        <Link className="cmp-button d-primary num" to={links.crewWith(ticked.map((r) => r.id))}>{`Crew a boat with ${ticked.length} ticked`}</Link>
        <a className="cmp-button" href={messageLink(ticked.map((r) => r.firstName))} target="_blank" rel="noopener noreferrer">Message them</a>
        <button type="button" className="cmp-button" onClick={onClear}>Clear</button>
      </div>
    </section>
  );
}
