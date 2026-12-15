import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { firstName } from "../rules/names";
import { FIX_LABELS, type NeedLine } from "./needsYouRules";
import { remindLink } from "./remind";

/** The line's fix: Remind opens WhatsApp with the message written; Open rower opens the rower. Crew boat opens the boat or its
 * session; See pieces opens Compare with that rower ticked and Pieces in view; Add a test score opens the test score form. */
export function FixButton({ line }: { line: NeedLine }) {
  if (line.fix === "remind") {
    return (
      <a className="ny-fix" href={remindLink(firstName(line.name))} target="_blank" rel="noopener noreferrer">
        {FIX_LABELS.remind}
      </a>
    );
  }
  if (line.fix === "openRower" && line.rowerId) return <Link className="ny-fix" to={links.rower(line.rowerId)}>{FIX_LABELS.openRower}</Link>;
  if (line.fix === "seePieces" && line.rowerId) return <Link className="ny-fix" to={links.comparePieces(line.rowerId)}>{FIX_LABELS.seePieces}</Link>;
  if (line.fix === "addTestScore" && line.rowerId) return <Link className="ny-fix" to={links.newTestScore(line.rowerId)}>{FIX_LABELS.addTestScore}</Link>;
  if (line.fix === "crewBoat" && line.sessionId) {
    // A boat with an empty seat opens its crewing; a boat only unsent, or no boats yet, opens the session (Send, Add boat).
    const to = line.boatId && (line.emptySeats ?? 0) > 0
      ? links.sessionBoat(line.sessionId, line.boatId) : links.waterSession(line.sessionId);
    return <Link className="ny-fix" to={to}>{FIX_LABELS.crewBoat}</Link>;
  }
  return null;
}
