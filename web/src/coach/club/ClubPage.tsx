import { SeasonSection } from "./SeasonSection";

/** Club (decision 124): the club's own settings. Season (term dates and Week starts on) for now; later sections
 * (Squads, Members, Verification, …) go beside it as further `<section>`s. */
export function ClubPage({ clubId, clubName = null }: { clubId: string; clubName?: string | null }) {
  return (
    <section className="coach-page club-page">
      <h1>Club</h1>
      <section aria-labelledby="club-season-heading" className="club-section">
        <h2 id="club-season-heading" className="pe-heading">Season</h2>
        <SeasonSection clubId={clubId} clubName={clubName} />
      </section>
    </section>
  );
}
