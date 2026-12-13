import { useState } from "react";
import { ROSTER_SORTS, SORT_DETAILS, SORT_LABELS, type RosterSort } from "../rules/coachingRules";
import type { RosterSquad } from "../predictions/rosterData";

const rowersText = (count: number) => `${count} rower${count === 1 ? "" : "s"}`;

/** Coaching's filters (CoachSortSheet), behind the list's one "Squad · Order" button (decision 62): one squad or all,
 *  and the order, each with a line saying what it does. Changes apply on Done; Reset goes back to all squads, behind
 *  target first. */
export function RosterFilters(
  { squads, rowerCount, squad, sort, onApply, onClose }:
  { squads: readonly RosterSquad[]; rowerCount: number; squad: string | null; sort: RosterSort;
    onApply: (squad: string | null, sort: RosterSort) => void; onClose: () => void },
) {
  const [pickedSquad, setPickedSquad] = useState<string | null>(squad);
  const [pickedSort, setPickedSort] = useState<RosterSort>(sort);

  const choice = (name: string, detail: string, on: boolean, pick: () => void) => (
    <button key={name} type="button" role="radio" aria-checked={on} className="rf-choice" onClick={pick}>
      <span className="rf-choice-text">
        <span className="rf-choice-name">{name}</span>
        <span className="rc-meta num">{detail}</span>
      </span>
      <span className="rf-check" aria-hidden="true">{on ? "✓" : ""}</span>
    </button>
  );

  return (
    <section className="rf-panel" aria-label="Show">
      <div className="rf-head">
        <button type="button" className="cal-text-button" onClick={() => { setPickedSquad(null); setPickedSort("behindTarget"); }}>Reset</button>
        <h2 className="rf-title">Show</h2>
        <button type="button" className="cal-text-button rf-done" onClick={() => { onApply(pickedSquad, pickedSort); onClose(); }}>Done</button>
      </div>
      <h3 className="rc-section">Squad</h3>
      <div className="rf-card" role="radiogroup" aria-label="Squad">
        {choice("All squads", rowersText(rowerCount), pickedSquad === null, () => setPickedSquad(null))}
        {squads.map((s) => choice(s.name, rowersText(s.memberIds.length), pickedSquad === s.id, () => setPickedSquad(s.id)))}
      </div>
      <h3 className="rc-section">Sort by</h3>
      <div className="rf-card" role="radiogroup" aria-label="Sort by">
        {ROSTER_SORTS.map((option) => choice(SORT_LABELS[option], SORT_DETAILS[option], pickedSort === option, () => setPickedSort(option)))}
      </div>
    </section>
  );
}
