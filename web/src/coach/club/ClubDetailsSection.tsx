import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { canEditClub, joinPolicyTag, type ClubRole } from "../rules/clubRole";
import { ClubEditDialog } from "./ClubEditDialog";
import { VerificationCard } from "./VerificationCard";
import { VerifiedBadge } from "./VerifiedBadge";
import { loadClubDetails, loadMyClubRole, verificationStatus, type ClubDetails, type Verification } from "./clubService";

interface Loaded {
  club: ClubDetails;
  role: ClubRole;
  status: Verification;
}

/** Club → Club details (ManageClubView's summary, ClubFormView in edit mode, Settings → Your club): the club's name with
 * its verified tag, description, who can join, focus and location; Edit club for the owner and co-owners; and for the
 * owner only, Verification (`ownerActions="hidden"` leaves that to the new Club page's Owner only card). The database
 * checks every change again. */
export function ClubDetailsSection({ clubId, client, onChanged, ownerActions = "inline" }: { clubId: string; client?: SupabaseClient; onChanged?: () => void; ownerActions?: "inline" | "hidden" }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [club, me] = await Promise.all([loadClubDetails(sb, clubId), loadMyClubRole(sb)]);
      // Only the owner's page asks where verification stands.
      const status = me.role === "owner" ? await verificationStatus(sb).catch((): Verification => "none") : "none";
      if (token !== latest.current) return;
      setData({ club, role: me.role, status });
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the club. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  if (error) {
    return (
      <div className="cal-error-row">
        <p className="form-error" role="alert">{error}</p>
        <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
      </div>
    );
  }
  if (data === null) return <p className="cal-note" aria-busy="true">Loading…</p>;
  const { club, role, status } = data;
  const tags = [joinPolicyTag(club.policy), club.focus, club.location].filter((t): t is string => !!t);
  return (
    <div className="club-details">
      <div className="cd-card">
        <h3 className="cd-name">
          {club.name}
          {club.isVerified && <VerifiedBadge />}
        </h3>
        <p className="cd-description">{club.description ?? "Your rowing community"}</p>
        <ul className="cd-tags">
          {tags.map((t) => <li key={t} className="cm-pill">{t}</li>)}
        </ul>
      </div>
      {canEditClub(role) && (
        <button type="button" className="cal-pill-button" onClick={() => setEditing(true)}>Edit club</button>
      )}
      {role === "owner" && ownerActions === "inline" && <VerificationCard clubName={club.name} status={status} client={client} onApplied={() => setData({ ...data, status: "pending" })} />}
      {editing && (
        <ClubEditDialog
          club={club}
          client={client}
          onSaved={async () => {
            await load();
            onChanged?.();
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
