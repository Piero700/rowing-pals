import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";

/** Stands where crewing a boat opens (Task 2.7 replaces it): `/boats/session/:id/boat/:boatId` and `/boats/saved/:id`; "new" is a new boat. */
export function CrewBoatPlaceholder({ sessionId }: { sessionId: string | null }) {
  return (
    <section className="coach-page pe-page">
      <h1>Crew a boat</h1>
      {sessionId && <Link className="pe-back" to={links.waterSession(sessionId)}>‹ Water session</Link>}
    </section>
  );
}
