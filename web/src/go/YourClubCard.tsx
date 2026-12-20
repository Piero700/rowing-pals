import type { YourClub } from "./clubService";
import { GoCard } from "./GoCard";
import { GoLink } from "./GoLink";

/** The welfare and safety officers (the roles shown to rowers), the club’s documents, and Report damage. */
export function YourClubCard({ club }: { club: YourClub }) {
  const roles = club.roles ?? [];
  const documents = club.documents ?? [];
  const canReport = (club.fleet ?? []).length > 0;
  if (roles.length === 0 && documents.length === 0 && !canReport) return null;
  return (
    <section className="week-day" aria-labelledby="go-club-heading">
      <h2 className="week-day-heading" id="go-club-heading">Your club</h2>
      <GoCard>
        {roles.map((r) => (
          <div className="go-link-row" key={r.id}>
            <span>{r.title}</span>
            <span className={`go-row-value ${r.person ? "go-sec" : "go-faint"}`}>{r.person ?? "Not named yet"}</span>
          </div>
        ))}
        {documents.length > 0 && (
          <GoLink className="go-link-row" to="/club">
            <span>Documents</span>
            <span className="go-row-value go-faint num">{documents.length}</span>
          </GoLink>
        )}
        {canReport && (
          <GoLink className="go-link-row" to="/report-damage">
            <span>Report damage to a boat</span>
            <span className="go-row-value go-brand">Report</span>
          </GoLink>
        )}
      </GoCard>
    </section>
  );
}
