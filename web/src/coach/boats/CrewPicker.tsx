// The picker beside the boat (CrewBoatView.picker, decision 130): "Choose for seat 2 · stroke side", then everyone the
// session is for: who said they can come, who hasn't answered (they can still be seated), who can't, folded with their
// reasons, and who is in a boat already. Sorted by best fit, 2k, name or side.
import type { ReactElement } from "react";
import { SORT_LABELS } from "../rules/crewPicker";
import type { Candidate, CandidateSection, CandidateSort } from "../rules/crewPicker";
import { ROWING_SIDE_LABELS } from "../rules/calendarTypes";

export interface CrewPickerProps {
  /** "Choose for seat 2 · stroke side"; null with no seat chosen. */
  title: string | null;
  /** "Available Sat 07:00": there are answers, so the list is in sections. */
  caption: string | null;
  candidates: readonly Candidate[];
  sort: CandidateSort;
  onSort: (by: CandidateSort) => void;
  hideCant: boolean;
  onHideCant: (hide: boolean) => void;
  /** The chosen seat has a rower in it, so it can be emptied. */
  canEmpty: boolean;
  /** A seat's title ("Seat 3", "Stroke") for the chip on a rower already in the boat. */
  seatTitleOf: (seat: number) => string;
  onChoose: (id: string) => void;
  onEmpty: () => void;
}

const SECTIONS: { id: CandidateSection; title: string }[] = [
  { id: "available", title: "Available" }, { id: "none", title: "No answer" }, { id: "cant", title: "Can’t" }, { id: "boat", title: "Already in a boat" },
];

export function CrewPicker({ title, caption, candidates, sort, onSort, hideCant, onHideCant, canEmpty, seatTitleOf, onChoose, onEmpty }: CrewPickerProps): ReactElement {
  if (title === null) {
    return (
      <div className="cb-picker">
        <h2 className="pe-heading">Choose a rower</h2>
        <p className="form-notice">Click a seat to choose who sits there.</p>
      </div>
    );
  }
  const asked = caption !== null;
  const rows = (list: readonly Candidate[]) => (
    <ul className="cb-list">
      {list.map((c) => (
        <li key={c.member.id}>
          <button type="button" className="cb-row cb-candidate" disabled={c.blockedReason !== null} onClick={() => onChoose(c.member.id)}>
            <span className="av-avatar" aria-hidden="true">{c.member.displayName.charAt(0)}</span>
            <span className="cb-candidate-text">
              <span className="cb-candidate-name">{c.member.displayName}</span>
              <span className="cb-candidate-detail num">{c.blockedReason ?? c.detail}</span>
            </span>
            {c.currentSeat !== null ? (
              <span className="cb-chip">{seatTitleOf(c.currentSeat)}</span>
            ) : c.fits && c.blockedReason === null ? (
              <span className="cb-fits">Fits</span>
            ) : c.isCox ? (
              <span className="cb-chip">{ROWING_SIDE_LABELS.cox}</span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
  const anyCant = candidates.some((c) => c.section === "cant");
  return (
    <div className="cb-picker">
      <div className="cb-picker-head">
        <h2 className="pe-heading">{title}</h2>
        {caption && <span className="cb-picker-caption num">{caption}</span>}
      </div>
      <div className="cb-picker-tools">
        <label className="cb-sort">Sort by
          <select className="cb-select" value={sort} onChange={(e) => onSort(e.target.value as CandidateSort)}>
            {(Object.keys(SORT_LABELS) as CandidateSort[]).map((s) => <option key={s} value={s}>{SORT_LABELS[s]}</option>)}
          </select>
        </label>
        {anyCant && (
          <label className="cb-hide"><input type="checkbox" checked={hideCant} onChange={(e) => onHideCant(e.target.checked)} /> Hide can’t</label>
        )}
      </div>
      <div className="cb-picker-card">
        {canEmpty && (
          <button type="button" className="cb-row cb-empty" onClick={onEmpty}>Empty this seat</button>
        )}
        {candidates.length === 0 && <p className="cb-nobody">{asked ? "Nobody is asked to this session." : "No rowers in the club yet."}</p>}
        {SECTIONS.map(({ id, title: name }) => {
          const list = candidates.filter((c) => c.section === id);
          if (list.length === 0 || (id === "cant" && hideCant)) return null;
          // With nobody to ask there is nothing to group by but who is seated.
          const heading = `${!asked && id === "available" ? "Rowers" : name} · ${list.length}`;
          return id === "cant" ? (
            <details key={id} className="cb-section"><summary className="cb-section-title num">{heading}</summary>{rows(list)}</details>
          ) : (
            <section key={id} className="cb-section" aria-label={heading}><h3 className="cb-section-title num">{heading}</h3>{rows(list)}</section>
          );
        })}
      </div>
    </div>
  );
}
