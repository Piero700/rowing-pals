import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { remindFee } from "../payments/feeService";
import { announce } from "../shared/announce";
import { useNeedsYou } from "./NeedsYouContext";
import { firstName } from "../rules/names";
import { FIX_LABELS, type NeedLine } from "./needsYouRules";
import { remindLink } from "./remind";

/** "Remind the 6" on an overdue fee (decision 137): sends the club's fee reminder to the people the line is about, then
 * reads the list again. A failure is said beside the button in the database's own words. */
function RemindFeeButton({ line, client }: { line: NeedLine; client?: SupabaseClient }) {
  const { refresh } = useNeedsYou();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remind = async () => {
    if (!line.feeId) return;
    setBusy(true);
    setError(null);
    try {
      const n = await remindFee(client ?? getSupabase(), line.feeId, line.userIds ? [...line.userIds] : null);
      announce(n === 1 ? "Reminded 1 person." : `Reminded ${n} people.`);
      refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t send the reminder. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="ny-fix" disabled={busy} onClick={() => void remind()}>{line.fixLabel ?? FIX_LABELS.remindFee}</button>
      {error && <span className="cal-error nd-error" role="alert">{error}</span>}
    </>
  );
}

/** The line's fix: Remind opens WhatsApp with the message written; Open rower opens the rower. Crew boat opens the boat or its
 * session; See pieces opens Sessions & results on that rower; Add a test score opens the test score form. */
export function FixButton({ line, mine = false, client }: { line: NeedLine; mine?: boolean; client?: SupabaseClient }) {
  // The club's own jobs (decision 137): their button goes where the line says, or reminds a fee's people.
  if (line.fix === "open" && line.to) return <Link className="ny-fix" to={line.to}>{line.fixLabel ?? FIX_LABELS.open}</Link>;
  if (line.fix === "remindFee" && line.feeId) return <RemindFeeButton line={line} client={client} />;
  // Your own answer is given on the rower page; there is nobody to remind.
  if (line.fix === "remind" && mine) return <a className="ny-fix" href="/go/">Answer</a>;
  if (line.fix === "remind") {
    return (
      <a className="ny-fix" href={remindLink(firstName(line.name), line.week?.name)} target="_blank" rel="noopener noreferrer">
        {FIX_LABELS.remind}
      </a>
    );
  }
  if (line.fix === "takeRegister" && line.sessionId) return <Link className="ny-fix" to={links.register(line.sessionId)}>{FIX_LABELS.takeRegister}</Link>;
  if (line.fix === "openRower" && line.rowerId) return <Link className="ny-fix" to={links.rower(line.rowerId)}>{FIX_LABELS.openRower}</Link>;
  if (line.fix === "seePieces" && line.rowerId) return <Link className="ny-fix" to={links.rowerResults(line.rowerId)}>{FIX_LABELS.seePieces}</Link>;
  if (line.fix === "addTestScore" && line.rowerId) return <Link className="ny-fix" to={links.newTestScore(line.rowerId)}>{FIX_LABELS.addTestScore}</Link>;
  if (line.fix === "crewBoat" && line.practiceId) return <Link className="ny-fix" to={links.planBoats(line.practiceId)}>{FIX_LABELS.crewBoat}</Link>;
  if (line.fix === "crewBoat" && line.sessionId) {
    // A boat with an empty seat opens its crewing; a boat only unsent, or no boats yet, opens the session (Send, Add boat).
    const to = line.boatId && (line.emptySeats ?? 0) > 0
      ? links.sessionBoat(line.sessionId, line.boatId) : links.waterSession(line.sessionId);
    return <Link className="ny-fix" to={to}>{FIX_LABELS.crewBoat}</Link>;
  }
  return null;
}
