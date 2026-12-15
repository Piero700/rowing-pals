// The picker beside the boat (CrewBoatView.picker): "Choose for seat 2 · stroke side", the rowers who can sit there with
// why anyone is blocked, and "Empty this seat". On a laptop it is always open; the footnote says who isn't offered.
import type { ReactElement } from "react";
import type { Candidate } from "../rules/crewPicker";
import { ROWING_SIDE_LABELS } from "../rules/calendarTypes";
import { clickOrTap } from "../shared/display";
import { useVersion } from "../version/VersionContext";

export interface CrewPickerProps {
  /** "Choose for seat 2 · stroke side"; null with no seat chosen. */
  title: string | null;
  /** "Available Sat 07:00". */
  caption: string | null;
  candidates: readonly Candidate[];
  /** The chosen seat has a rower in it, so it can be emptied. */
  canEmpty: boolean;
  /** A seat's title ("Seat 3", "Stroke") for the chip on a rower already in the boat. */
  seatTitleOf: (seat: number) => string;
  /** "Only rowers who said they can make it are offered. 3 haven’t answered yet."; null with none waiting. */
  note: string | null;
  onChoose: (id: string) => void;
  onEmpty: () => void;
}

export function CrewPicker({ title, caption, candidates, canEmpty, seatTitleOf, note, onChoose, onEmpty }: CrewPickerProps): ReactElement {
  const isNew = useVersion().version === "new";
  if (title === null) {
    return (
      <div className="cb-picker">
        <h2 className="pe-heading">Choose a rower</h2>
        <p className="form-notice">{clickOrTap(isNew, "Click", "Tap")} a seat to choose who sits there.</p>
      </div>
    );
  }
  return (
    <div className="cb-picker">
      <div className="cb-picker-head">
        <h2 className="pe-heading">{title}</h2>
        {caption && <span className="cb-picker-caption num">{caption}</span>}
      </div>
      <div className="cb-picker-card">
        {canEmpty && (
          <button type="button" className="cb-row cb-empty" onClick={onEmpty}>Empty this seat</button>
        )}
        {candidates.length === 0 && (
          <p className="cb-nobody">Nobody to offer yet: rowers appear here once they say they can make it.</p>
        )}
        <ul className="cb-list">
          {candidates.map((c) => (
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
      </div>
      {note && <p className="form-notice">{note}</p>}
    </div>
  );
}
