// Sessions & results (decision 130): the club's erg and gym sessions, Coming up and Past, with the squad's average, how far
// off target it was and who noted it. Choosing a rower shows their own numbers, which is what the Notebook was for. Each
// opens its own page. The erg session editor sits beside the list on a laptop, and takes over a narrow window.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useMemo, useState, type ReactNode } from "react";
import { Link, matchPath, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { useNeedsYou } from "../needs/NeedsYouContext";
import type { PredictionRunner } from "../predictions/usePredictions";
import { parseDay } from "../rules/calendarRules";
import * as nb from "../rules/notebookRules";
import { splitTenthsText } from "../rules/workoutRules";
import { SplitView } from "../shell/SplitView";
import { Breadcrumb } from "../shared/Breadcrumb";
import { FilterChip } from "../shared/CoachFilterBar";
import { LoadError } from "../shared/LoadError";
import { useToday } from "../shared/useToday";
import { LandSessionEditor } from "./LandSessionEditor";
import { tone } from "./ResultsTable";
import { rowerLines, sessionRows } from "./sessionList";
import { SessionTable } from "./SessionTable";
import { useSessionList } from "./useSessionList";
import { useTargets } from "./useTargets";

type Open = { kind: "none" } | { kind: "new" } | { kind: "edit"; id: string } | { kind: "session"; id: string };

function openFor(pathname: string): Open | null {
  if (pathname === "/workouts" || pathname === "/workouts/") return { kind: "none" };
  if (matchPath("/workouts/new", pathname)) return { kind: "new" };
  const edit = matchPath("/workouts/:id/edit", pathname);
  if (edit) return { kind: "edit", id: edit.params.id! };
  const results = matchPath("/workouts/:id", pathname);
  return results ? { kind: "session", id: results.params.id! } : null;
}

/** How many past sessions show at first, and each Show more adds. */
const PAGE = 50;

export function WorkoutsPage({ clubId, client, now, runner }: { clubId: string; client?: SupabaseClient; now?: Date; runner?: PredictionRunner }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const open = openFor(location.pathname);
  const today = useToday(now);
  // Read again when the open page changes: an erg session may have been set, edited or deleted.
  const { data, error, retry } = useSessionList(clubId, { client, now, version: location.pathname });
  const targets = useTargets(clubId, today, { client, runner });
  const { team } = useNeedsYou();
  const [shown, setShown] = useState(PAGE);

  // An address naming a squad or rower that is gone reads as everyone.
  const squadId = data?.squads.find((s) => s.id === query.get("squad"))?.id ?? null;
  const rower = data?.rowers.find((r) => r.id === query.get("rower")) ?? null;
  const rowerId = rower?.id ?? null;
  const { target } = targets;
  const rows = useMemo(() => data && sessionRows(data, { squadId, rowerId, target }), [data, squadId, rowerId, target]);
  const summary = useMemo(() => (rowerId === null ? null : nb.summary(rowerLines(data, rowerId, target))), [data, rowerId, target]);

  if (open === null) return <Navigate to={links.workouts} replace />;
  // An erg session's old address.
  if (open.kind === "session") return <Navigate to={links.workout(open.id)} replace />;

  const openId = open.kind === "edit" ? open.id : null;
  const names = new Map(data?.rowers.map((r) => [r.id, r.name]));
  const coachName = (id: string) => (id === team.myId ? "You" : team.people.get(id) ?? names.get(id) ?? "A coach");
  const pick = (name: "squad" | "rower", id: string) => {
    setShown(PAGE);
    setQuery((q) => {
      const next = new URLSearchParams(q);
      if (id === "all") next.delete(name);
      else next.set(name, id);
      return next;
    });
  };
  const all = { id: "all", name: "All" };
  const table = { rowerName: rower?.name ?? null, coachName, selectedId: openId };
  const filtered = squadId !== null || rowerId !== null;

  const list: ReactNode = (
    <div className="wk-list sl-list">
      {error !== null && <LoadError what={data ? "the latest sessions" : "sessions"} detail={error} onRetry={retry} />}
      {!data && error === null && <p className="form-notice" aria-busy="true">Loading…</p>}
      {data && (
        <div className="cf-bar">
          <FilterChip label="Squad" value={squadId ?? "all"} options={[all, ...data.squads]} onPick={(id) => pick("squad", id)} />
          <FilterChip label="Rower" value={rowerId ?? "all"} options={[all, ...data.rowers]} onPick={(id) => pick("rower", id)} />
        </div>
      )}
      {targets.error && data && (
        <div className="pe-retry">
          <p className="form-error" role="alert">{targets.error}</p>
          <button type="button" className="cal-pill-button" onClick={targets.retry}>Try again</button>
        </div>
      )}
      {rower && summary && (
        <div className="rs-stats" role="group" aria-label={`${rower.name}’s sessions`}>
          <Stat value={`${summary.done} of ${summary.of}`} label="past erg sessions" />
          <Stat value={targets.pending ? "…" : summary.averageDelta === null ? "–" : nb.deltaText(summary.averageDelta)} label="average vs target" className={tone(summary.averageDelta)} />
          <Stat value={summary.fastestMs === null ? "–" : splitTenthsText(summary.fastestMs)} label="fastest piece" />
        </div>
      )}
      {rows && rows.coming.length === 0 && rows.past.length === 0 && (
        <p className="form-notice">{filtered ? "No erg or gym sessions for that choice." : "No erg or gym sessions yet. Press New erg session to set one: the rowers it’s for see it in their week."}</p>
      )}
      {rows && rows.coming.length > 0 && (
        <>
          <div className="bt-section"><h2 className="pe-heading">Coming up</h2></div>
          <SessionTable label="Coming up" rows={rows.coming} {...table} />
        </>
      )}
      {rows && rows.past.length > 0 && (
        <>
          <div className="bt-section"><h2 className="pe-heading">Past</h2></div>
          <SessionTable label="Past" rows={rows.past.slice(0, shown)} {...table} />
          {rows.past.length > shown && <button type="button" className="cal-pill-button sl-more" onClick={() => setShown(shown + PAGE)}>Show more</button>}
        </>
      )}
    </div>
  );

  let detail: ReactNode = null;
  if (open.kind === "new") {
    detail = <LandSessionEditor key={`new-${location.search}`} workoutId={null} clubId={clubId} client={client} />;
  } else if (open.kind === "edit") {
    detail = <LandSessionEditor key={open.id} workoutId={open.id} clubId={clubId} client={client} />;
  }

  return (
    <section className="coach-page wk-page">
      <div className="bt-head-row">
        <h1>Sessions &amp; results</h1>
        <Breadcrumb context={data?.ergs.find((e) => e.source.workout.id === openId)?.source.workout.title ?? rower?.name} />
        <Link className="cal-pill-button d-primary" to={links.newWorkout(parseDay(today) ?? new Date())}>New erg session</Link>
      </div>
      {detail === null ? list : <SplitView list={list} detail={detail} onBack={() => navigate(links.workouts)} />}
    </section>
  );
}

function Stat({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  return (
    <div className="rs-stat">
      <span className={`rs-stat-value num ${className}`}>{value}</span>
      <span className="rs-stat-label">{label}</span>
    </div>
  );
}
