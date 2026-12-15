import { Link } from "react-router-dom";
import { kmText } from "../../lib/format";
import { links } from "../calendar/calendarLinks";
import { percentText } from "../rules/calendarRules";
import { countText } from "../shared/display";
import { useFilterPath } from "../shared/useCoachFilter";
import { NEEDS } from "../tokens";
import { useNeedsYou, type SquadTotals } from "./NeedsYouContext";
import type { ProgressStatus } from "./needsYouRules";

/** What a number that isn't there says: still working, or it couldn't be read. */
const missing = (status: ProgressStatus) => (status === "loading" ? "…" : "—");

function rowsOf({ rowers, attendance, ergMetres, trend }: SquadTotals, status: ProgressStatus) {
  const everyone = countText(rowers, "rower");
  return [
    {
      name: "Attendance", to: links.attendanceWeeks, value: percentText(attendance) ?? "—",
      detail: attendance.counted === 0 ? "No registers taken yet" : `${attendance.attended} of ${attendance.counted} marks`,
    },
    { name: "Erg km", to: "/rowers", value: ergMetres === null ? missing(status) : kmText(ergMetres), detail: everyone },
    {
      name: "2k trend", to: "/compare", value: trend === null ? missing(status) : trend.counted === 0 ? "—" : `${trend.faster} of ${trend.counted} faster`,
      detail: trend === null ? (status === "loading" ? "Working out predictions…" : "Couldn’t be worked out") : `Covers ${trend.counted} of ${everyone}`,
    },
  ];
}

/** "Squad · last 4 weeks" (decision 130): attendance, erg km and the 2k trend with how many rowers it covers, for the
 * rowers in view. Each opens the page with the detail. */
export function SquadTotalsCard({ view }: { view: Set<string> | null }) {
  const { totalsFor, team, data, progress } = useNeedsYou();
  const filterPath = useFilterPath();
  // The pages these open take one squad: the one picked, or the only one the picked coach looks after.
  const path = (to: string) => {
    const [bare, query = ""] = filterPath(to).split("?");
    const params = new URLSearchParams(query);
    if (view?.size === 1) params.set("squad", [...view][0]);
    const text = params.toString();
    return text === "" ? bare : `${bare}?${text}`;
  };
  const ids = view === null || !data ? null : new Set(data.members.filter((m) => team.squadsOf(m.id).some((id) => view.has(id))).map((m) => m.id));
  // Until the squads are read nobody is in one, which would read as "0 rowers".
  const totals = view !== null && !team.ready ? null : totalsFor(ids);
  return (
    <section className="st" aria-labelledby="st-title">
      <h2 id="st-title" className="nd-title num">Squad · last {NEEDS.weeks} weeks</h2>
      <div className="ny-card">
        {!totals && <p className="ny-empty" aria-busy="true">Loading…</p>}
        {totals && rowsOf(totals, progress.status).map((r) => (
          <Link key={r.name} className="st-row" to={path(r.to)}>
            <span className="st-name">{r.name}</span>
            <span className="st-value num">{r.value}</span>
            <span className="st-detail num">{r.detail}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
