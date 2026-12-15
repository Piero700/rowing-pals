import { useId, useState } from "react";
import { Link } from "react-router-dom";
import type { Prediction, SessionInput } from "../../../paceEngine";
import { links } from "../../calendar/calendarLinks";
import { explainedPieces, explainPrediction, explanationText } from "../../predictions/explainPrediction";
import { metresText } from "../../../lib/format";
import { durationMsText } from "../../rules/coachingRules";
import { useFilterPath } from "../../shared/useCoachFilter";
import { dayMonth } from "../dayMonth";

/** The post a piece came from: its id is the session's, or the session's plus a segment suffix. Null when the session
 *  isn't one we know of (a piece the page can't open). */
const sessionOf = (pieceId: string, known: ReadonlySet<string>): string | null => {
  if (known.has(pieceId)) return pieceId;
  for (const id of known) if (pieceId.startsWith(`${id}-`)) return id;
  return null;
};

const sizeText = (p: SessionInput): string => {
  const metres = metresText(p.distanceM);
  return p.timeS !== null && p.timeS > 0 ? `${metres} in ${durationMsText(Math.round(p.timeS * 1000))}` : metres;
};

/** What a predicted 2k is made from (decision 125): one line, opening to the pieces behind it. `postIds` are the
 *  rower's sessions, so a piece can link to its post; a typed-in score links to the Tests tab. */
export function PredictionExplainer(
  { prediction, history, today, rowerId, postIds, prefix = "" }:
  { prediction: Prediction; history: SessionInput[]; today: Date; rowerId: string; postIds: ReadonlySet<string>; prefix?: string },
) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const keep = useFilterPath();
  const explanation = explainPrediction(prediction, history, today);
  const text = `${prefix}${explanationText(explanation)}`;
  if (explanation.pieces === 0) return <p className="rc-meta pe-explain">{text}</p>;
  const pieces = explainedPieces(history, today);
  return (
    <div className="pe-explain">
      <button type="button" className="pe-explain-toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        <span className="rc-meta num">{text}</span>
        <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <ul className="pe-explain-list" id={listId} aria-label="Pieces behind the prediction">
          {pieces.map((p) => {
            const session = p.declared ? null : sessionOf(p.id, postIds);
            const line = (
              <>
                <span className="num">{dayMonth(p.date)}</span>
                <span className="num">{sizeText(p)}</span>
                {p.declared && <span className="rc-meta">Score entered</span>}
              </>
            );
            return (
              <li key={p.id}>
                {p.declared
                  ? <Link className="pe-explain-piece" to={keep(`${links.rower(rowerId)}/tests`)}>{line}</Link>
                  : session !== null
                    ? <Link className="pe-explain-piece" to={keep(links.post(rowerId, session))}>{line}</Link>
                    : <span className="pe-explain-piece">{line}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
