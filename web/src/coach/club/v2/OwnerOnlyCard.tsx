import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../../lib/supabase";
import { deleteClub, transferClubOwnership, verificationStatus, type ClubPerson, type Verification } from "../clubService";
import { OwnershipDialogs, type OwnershipAsk } from "../OwnershipDialogs";
import { VerificationCard } from "../VerificationCard";

/** Club → Owner only (new version): what only the owner can do, apart from the sections, edged in the error colour. Verification,
 * Hand over ownership and Delete club, each asking first with the same questions the Members section asks inline. */
export function OwnerOnlyCard({ clubName, others, client, onClubGone, onHandedOver }: {
  clubName: string; others: ClubPerson[]; client?: SupabaseClient; onClubGone?: () => void; onHandedOver: () => void;
}) {
  const [status, setStatus] = useState<Verification>("none");
  const [ask, setAsk] = useState<OwnershipAsk>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const sb = useCallback(() => client ?? getSupabase(), [client]);

  // The same question the Details section asked the owner: where verification stands (no answer means "not verified").
  useEffect(() => {
    void verificationStatus(sb()).then((s) => mounted.current && setStatus(s), () => undefined);
  }, [sb]);

  async function perform(change: () => Promise<void>, leaves: boolean): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await change();
      if (leaves) {
        onClubGone?.();
        return;
      }
      onHandedOver();
    } catch (e) {
      if (mounted.current) setError(e instanceof Error && e.message ? e.message : "Couldn’t do that.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <section className="club-owner-section" aria-labelledby="club-owner-heading">
      <h2 id="club-owner-heading" className="pe-heading">Owner only</h2>
      <div className="club-owner-card">
        <VerificationCard clubName={clubName} status={status} client={client} onApplied={() => setStatus("pending")} />
        <div className="club-owner-action">
          <div className="cm-card">
            <button type="button" className="cm-card-button" disabled={busy || others.length === 0} onClick={() => setAsk("pickOwner")}>Hand over ownership</button>
          </div>
          <p className="cal-note">The new owner runs the club; you stay as a co-owner.</p>
          {others.length === 0 && <p className="cal-note">You’re the only member. Delete the club to leave it.</p>}
        </div>
        <div className="club-owner-action">
          <div className="cm-card">
            <button type="button" className="cm-card-button cm-card-destructive" disabled={busy} onClick={() => setAsk("delete")}>Delete club</button>
          </div>
          <p className="cal-note">Deletes the club, its squads, calendar and boats for everyone. This can't be undone.</p>
        </div>
        {error && <p className="cal-error" role="alert">{error}</p>}
      </div>
      <OwnershipDialogs
        ask={ask}
        setAsk={setAsk}
        others={others}
        clubName={clubName}
        onHandOver={(to) => void perform(() => transferClubOwnership(sb(), to.id), false)}
        onDelete={() => void perform(() => deleteClub(sb()), true)}
      />
    </section>
  );
}
