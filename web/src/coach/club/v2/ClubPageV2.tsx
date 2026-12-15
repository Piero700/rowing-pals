import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { ChallengesSection } from "../ChallengesSection";
import { ClubDetailsSection } from "../ClubDetailsSection";
import { ClubTestsSection } from "../ClubTestsSection";
import { MembersSection } from "../MembersSection";
import { SeasonSection } from "../SeasonSection";
import { SquadsSection } from "../SquadsSection";
import { Breadcrumb } from "../../shared/Breadcrumb";
import { loadClubMembers, loadMyClubRole, type ClubPerson } from "../clubService";
import { OwnerOnlyCard } from "./OwnerOnlyCard";
import { SquadCoachesList } from "./SquadCoachesList";

const SECTIONS = [
  { id: "details", label: "Details" },
  { id: "squads", label: "Squads" },
  { id: "members", label: "Members and roles" },
  { id: "season", label: "Season" },
  { id: "tests", label: "Tests and challenges" },
] as const;

/** Club, new version: a section index (a sticky column on the left of the cards, at every width), the
 * sections as cards in two columns, and last, for the owner only, Owner only (Verification, Hand over ownership, Delete
 * club) apart from everything else. Sections load their own data and show their own errors. */
export function ClubPageV2({ clubId, clubName = null, onClubGone, onClubChanged }: { clubId: string; clubName?: string | null; onClubGone?: () => void; onClubChanged?: () => void }) {
  const { hash } = useLocation();
  const [reload, setReload] = useState(0);
  // Squads or members changed in their own section: the Squad coaches list reads again (nothing remounts).
  const [teamReload, setTeamReload] = useState(0);
  const teamChanged = useCallback(() => setTeamReload((n) => n + 1), []);
  const [owner, setOwner] = useState<{ myId: string; others: ClubPerson[] } | null>(null);

  // The same owner check the sections use: the signed-in coach's own club role. Anyone else, or no answer, sees no Owner only.
  const loadOwner = useCallback(async (alive: () => boolean) => {
    try {
      const sb = getSupabase();
      const me = await loadMyClubRole(sb);
      if (me.role !== "owner") return alive() && setOwner(null);
      const members = await loadClubMembers(sb, clubId);
      if (alive()) setOwner({ myId: me.id, others: members.filter((m) => m.id !== me.id) });
    } catch {
      if (alive()) setOwner(null);
    }
  }, [clubId]);

  // `reload` goes up after a hand-over: Members remounts (reads again) and the owner check re-runs. Details is left alone: in
  // hidden mode everything it shows (Edit club) is open to the owner and co-owners alike, and remounting would drop an open edit.
  useEffect(() => {
    let live = true;
    void loadOwner(() => live);
    return () => {
      live = false;
    };
  }, [loadOwner, reload]);

  useEffect(() => {
    if (SECTIONS.some((s) => `#${s.id}` === hash)) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash]);

  return (
    <section className="coach-page club-page club-page-v2">
      <div className="club-v2-head">
        <h1>Club</h1>
        <Breadcrumb context={SECTIONS.find((s) => `#${s.id}` === hash)?.label} />
      </div>
      <div className="club-v2-layout">
        <nav className="club-index" aria-label="Club sections">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="club-index-link" aria-current={hash === `#${s.id}` ? "location" : undefined}>{s.label}</a>
          ))}
        </nav>
        <div className="club-v2-cards">
          <section id="details" className="club-card" aria-labelledby="club-details-heading">
            <h2 id="club-details-heading" className="pe-heading">Details</h2>
            <ClubDetailsSection clubId={clubId} onChanged={onClubChanged} ownerActions="hidden" />
          </section>
          <section id="squads" className="club-card" aria-labelledby="club-squads-heading">
            <h2 id="club-squads-heading" className="pe-heading">Squads</h2>
            <SquadsSection clubId={clubId} onChanged={teamChanged} />
            <SquadCoachesList clubId={clubId} reload={teamReload + reload} />
          </section>
          <section id="members" className="club-card" aria-labelledby="club-members-heading">
            <h2 id="club-members-heading" className="pe-heading">Members and roles</h2>
            <MembersSection key={`members-${reload}`} clubId={clubId} clubName={clubName} onClubGone={onClubGone} onChanged={teamChanged} ownerActions="hidden" />
          </section>
          <section id="season" className="club-card" aria-labelledby="club-season-heading">
            <h2 id="club-season-heading" className="pe-heading">Season</h2>
            <SeasonSection clubId={clubId} clubName={clubName} />
          </section>
          <section id="tests" className="club-card" aria-labelledby="club-tests-heading">
            <h2 id="club-tests-heading" className="pe-heading">Tests and challenges</h2>
            <ChallengesSection clubId={clubId} />
            <ClubTestsSection clubId={clubId} />
          </section>
          {owner && (
            <OwnerOnlyCard
              clubName={clubName ?? "the club"}
              others={owner.others}
              onClubGone={onClubGone}
              onHandedOver={() => setReload((n) => n + 1)}
            />
          )}
        </div>
      </div>
    </section>
  );
}
