import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { ChallengesSection } from "../ChallengesSection";
import { ClubDetailsSection } from "../ClubDetailsSection";
import { ClubTestsSection } from "../ClubTestsSection";
import { MembersSection } from "../MembersSection";
import { SeasonSection } from "../SeasonSection";
import { SquadsSection } from "../SquadsSection";
import { CommitteeSection } from "../CommitteeSection";
import { DocumentsSection } from "../DocumentsSection";
import { NewJoinersSection } from "../NewJoinersSection";
import { clubManagementReady } from "../committeeService";
import { ClubSafetySection, useSafetySection } from "../../safety/ClubSafetySection";
import { Breadcrumb } from "../../shared/Breadcrumb";
import { loadClubMembers, loadMyClubRole, type ClubPerson } from "../clubService";
import { OwnerOnlyCard } from "./OwnerOnlyCard";
import { SquadCoachesList } from "./SquadCoachesList";

/** `needs`: shown only once the club-management migration has run ("management"), or once the Safety section is mounted. */
const SECTIONS: readonly { id: string; label: string; needs?: "management" | "safety" }[] = [
  { id: "details", label: "Details" },
  { id: "squads", label: "Squads" },
  { id: "members", label: "Members and roles" },
  { id: "committee", label: "Committee", needs: "management" },
  { id: "documents", label: "Documents", needs: "management" },
  { id: "safety", label: "Safety", needs: "safety" },
  { id: "joiners", label: "New joiners" },
  { id: "season", label: "Season" },
  { id: "tests", label: "Tests and challenges" },
];

/** Club: a section index (a sticky column on the left of the cards, at every width), the
 * sections as cards in two columns, and last, for the owner only, Owner only (Verification, Hand over ownership, Delete
 * club) apart from everything else. Sections load their own data and show their own errors. */
export function ClubPageV2({ clubId, clubName = null, onClubGone, onClubChanged }: { clubId: string; clubName?: string | null; onClubGone?: () => void; onClubChanged?: () => void }) {
  const { hash } = useLocation();
  const [reload, setReload] = useState(0);
  // Squads or members changed in their own section: the Squad coaches list reads again (nothing remounts).
  const [teamReload, setTeamReload] = useState(0);
  const teamChanged = useCallback(() => setTeamReload((n) => n + 1), []);
  const [owner, setOwner] = useState<{ myId: string; others: ClubPerson[] } | null>(null);
  // Committee and Documents (decision 137) wait for the club-management migration; until it has run they're left out.
  const [management, setManagement] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const ready = await clubManagementReady(getSupabase(), clubId);
        if (live) setManagement(ready);
      } catch {
        if (live) setManagement(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [clubId]);

  // Club › Safety (decision 137): the water flag, what rowers need and incident reports, once the migration has run.
  const safetyShown = useSafetySection(clubId);
  const safety: ReactNode = management && safetyShown !== false ? <ClubSafetySection clubId={clubId} /> : null;
  const sections = SECTIONS.filter((s) => (s.needs === "management" ? management : s.needs === "safety" ? safety !== null : true));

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
    if (sections.some((s) => `#${s.id}` === hash)) document.getElementById(hash.slice(1))?.scrollIntoView?.();
    // The sections that wait for the migration appear once it is known to have run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, management]);

  return (
    <section className="coach-page club-page club-page-v2">
      <div className="club-v2-head">
        <h1>Club</h1>
        <Breadcrumb context={sections.find((s) => `#${s.id}` === hash)?.label} />
      </div>
      <div className="club-v2-layout">
        <nav className="club-index" aria-label="Club sections">
          {sections.map((s) => (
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
          {management && (
            <section id="committee" className="club-card" aria-labelledby="club-committee-heading">
              <h2 id="club-committee-heading" className="pe-heading">Committee</h2>
              <CommitteeSection clubId={clubId} />
            </section>
          )}
          {management && (
            <section id="documents" className="club-card" aria-labelledby="club-documents-heading">
              <h2 id="club-documents-heading" className="pe-heading">Documents</h2>
              <DocumentsSection clubId={clubId} />
            </section>
          )}
          {safety !== null && (
            <section id="safety" className="club-card" aria-labelledby="club-safety-heading">
              <h2 id="club-safety-heading" className="pe-heading">Safety</h2>
              {safety}
            </section>
          )}
          <section id="joiners" className="club-card" aria-labelledby="club-joiners-heading">
            <h2 id="club-joiners-heading" className="pe-heading">New joiners</h2>
            <NewJoinersSection clubId={clubId} onChanged={teamChanged} />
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
