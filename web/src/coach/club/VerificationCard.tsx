import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { VerifiedBadge } from "./VerifiedBadge";
import { applyForVerification, type Verification } from "./clubService";

const TITLES: Record<Verification, string> = { none: "Not verified", pending: "Waiting to be checked", declined: "Not approved", verified: "Verified" };

const detail = (status: Verification, clubName: string): string => {
  switch (status) {
    case "none": return "Verified clubs show a tag beside their name everywhere it appears, so people joining know it’s the real club.";
    case "pending": return "We’ve got your application. The tag appears by itself once it’s approved.";
    case "declined": return "We couldn’t confirm the club this time. You can add more detail and apply again.";
    case "verified": return `The tag shows beside ${clubName} in search, on the club and on every member’s profile.`;
  }
};

/** Settings → Your club → Verification (ClubVerificationView, decision 98), shown to the owner only: where the club stands,
 * an optional note of up to 500 characters, and Apply for verification (Apply again after a no). */
export function VerificationCard({ clubName, status, client, onApplied }: { clubName: string; status: Verification; client?: SupabaseClient; onApplied: () => void }) {
  const note = useId();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canApply = status === "none" || status === "declined";

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      await applyForVerification(client ?? getSupabase(), message);
      onApplied();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t send the application.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cd-verification" aria-label="Verification">
      <h3 className="pe-heading">Verification</h3>
      <div className="cm-card">
        <div className="grouped-row">
          <span className="grouped-row-label">Club</span>
          <span className="grouped-row-value cd-club">{clubName}{status === "verified" && <VerifiedBadge />}</span>
        </div>
        <div className="grouped-row">
          <span className="grouped-row-label">Status</span>
          <span className={`grouped-row-value${status === "verified" ? " cd-success" : ""}`}>{TITLES[status]}</span>
        </div>
      </div>
      <p className="form-notice">{detail(status, clubName)}</p>
      {canApply && (
        <>
          <h3 className="pe-heading">A note for us · optional</h3>
          <div className="cm-card">
            <div className="grouped-row">
              <textarea id={note} className="grouped-field" aria-label="A note for us" rows={3} maxLength={500} placeholder="Your club’s website, British Rowing code, or your role" value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
          </div>
          <p className="form-notice">We check that the club is real and that you run it, then add the tag. It usually takes a few days.</p>
          {error && <p className="cal-error" role="alert">{error}</p>}
          <button type="button" className="cal-pill-button" disabled={busy} onClick={() => void apply()}>{status === "declined" ? "Apply again" : "Apply for verification"}</button>
        </>
      )}
    </section>
  );
}
