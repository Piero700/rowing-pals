import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { ChallengesSection } from "./ChallengesSection";
import { ClubDetailsSection } from "./ClubDetailsSection";
import { ClubTestsSection } from "./ClubTestsSection";
import { MembersSection } from "./MembersSection";
import { SeasonSection } from "./SeasonSection";
import { SquadsSection } from "./SquadsSection";

/** Club (decision 124): the club's own settings, in this order: Club details (with Verification for the owner), Squads,
 * Members, Season, Challenges and Club tests. `#squads` in the address (the Rowers page's Squads button) scrolls to Squads.
 * `onClubGone` runs after Leave club or Delete club, when this coach has no club any more; `onClubChanged` after Edit club,
 * so the sidebar shows the new name. */
export function ClubPage({ clubId, clubName = null, onClubGone, onClubChanged }: { clubId: string; clubName?: string | null; onClubGone?: () => void; onClubChanged?: () => void }) {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#squads") document.getElementById("club-squads-heading")?.scrollIntoView?.();
  }, [hash]);
  return (
    <section className="coach-page club-page">
      <h1>Club</h1>
      <section aria-labelledby="club-details-heading" className="club-section">
        <h2 id="club-details-heading" className="pe-heading">Club details</h2>
        <ClubDetailsSection clubId={clubId} onChanged={onClubChanged} />
      </section>
      <section aria-labelledby="club-squads-heading" className="club-section">
        <h2 id="club-squads-heading" className="pe-heading">Squads</h2>
        <SquadsSection clubId={clubId} />
      </section>
      <section aria-labelledby="club-members-heading" className="club-section">
        <h2 id="club-members-heading" className="pe-heading">Members</h2>
        <MembersSection clubId={clubId} clubName={clubName} onClubGone={onClubGone} />
      </section>
      <section aria-labelledby="club-season-heading" className="club-section">
        <h2 id="club-season-heading" className="pe-heading">Season</h2>
        <SeasonSection clubId={clubId} clubName={clubName} />
      </section>
      <section aria-labelledby="club-challenges-heading" className="club-section">
        <h2 id="club-challenges-heading" className="pe-heading">Challenges</h2>
        <ChallengesSection clubId={clubId} />
      </section>
      <section aria-labelledby="club-tests-heading" className="club-section">
        <h2 id="club-tests-heading" className="pe-heading">Club tests</h2>
        <ClubTestsSection clubId={clubId} />
      </section>
    </section>
  );
}
