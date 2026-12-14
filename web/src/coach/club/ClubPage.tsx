import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { MembersSection } from "./MembersSection";
import { SeasonSection } from "./SeasonSection";
import { SquadsSection } from "./SquadsSection";

/** Club (decision 124): the club's own settings. Squads, Members and Season for now; later sections (Club details,
 * Verification, …) go beside them as further `<section>`s. `#squads` in the address (the Rowers page's Squads button)
 * scrolls to Squads. `onClubGone` runs after Leave club or Delete club, when this coach has no club any more. */
export function ClubPage({ clubId, clubName = null, onClubGone }: { clubId: string; clubName?: string | null; onClubGone?: () => void }) {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#squads") document.getElementById("club-squads-heading")?.scrollIntoView?.();
  }, [hash]);
  return (
    <section className="coach-page club-page">
      <h1>Club</h1>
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
    </section>
  );
}
