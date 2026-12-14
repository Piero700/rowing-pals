import { Link } from "react-router-dom";
import { needsPrompt, resolveFilter, type CoachFilter } from "./coachFilter";
import { LoadError } from "./LoadError";
import type { Named } from "./useCoachingTeam";

/** "Coach: All / Me / <names>" and "Squad: All / <names>" in a page's header (decision 125). When a coach is picked
 * and no squad has a coach yet, a line says where to set that up instead of leaving the filter doing nothing. */
export function CoachFilterBar(
  { filter, onChange, coaches, squads, squadCoaches, myId, loaded, error, onRetry }:
  { error?: string | null; onRetry?: () => void; filter: CoachFilter; onChange: (f: CoachFilter) => void; coaches: Named[]; squads: Named[]; squadCoaches: Map<string, string[]>; myId: string; loaded: boolean },
) {
  // An address naming a coach or squad that is gone reads as All once the lists are known.
  const { coach, squad } = resolveFilter(filter, coaches.map((c) => c.id), squads.map((x) => x.id), loaded, myId);
  return (
    <div className="cf-bar">
      <label className="cmp-field">
        <span className="cmp-field-label">Coach</span>
        <select className="cmp-select" value={coach} onChange={(e) => onChange({ ...filter, coach: e.target.value })}>
          <option value="all">All</option>
          <option value="me">Me</option>
          {coaches.filter((c) => c.id !== myId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="cmp-field">
        <span className="cmp-field-label">Squad</span>
        <select className="cmp-select" value={squad} onChange={(e) => onChange({ ...filter, squad: e.target.value })}>
          <option value="all">All</option>
          {squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {error && <LoadError what="coaches and squads" detail={error} onRetry={onRetry ?? (() => {})} />}
      {loaded && needsPrompt({ ...filter, coach }, squadCoaches) && (
        <p className="cal-note cf-prompt">Pick the squads you coach in <Link to="/club#squads">Club → Squads</Link></p>
      )}
    </div>
  );
}
