import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { loadNextWeek, loadWeekStart } from "../../calendar/calendarService";
import { links } from "../../calendar/calendarLinks";
import { compareRows, predictionOn, weeksPeriod } from "../../compare/compareModel";
import { loadCompare, type CompareData } from "../../compare/compareService";
import { answersOf } from "../../needs/needsYouRules";
import { isShowable } from "../../predictions/predictionHistory";
import { type PredictionRunner, usePredictions } from "../../predictions/usePredictions";
import type { WeekStart } from "../../rules/calendarRules";
import type { NextWeekData } from "../../calendar/calendarTypes";
import { startOfDay } from "../../rules/dates";
import { Breadcrumb } from "../../shared/Breadcrumb";
import { CoachFilterBar } from "../../shared/CoachFilterBar";
import { filterRowers, resolveFilter, squadsInView } from "../../shared/coachFilter";
import { useCoachFilter, useFilterPath } from "../../shared/useCoachFilter";
import { useCoachingTeam } from "../../shared/useCoachingTeam";
import { ListPanel } from "../../shell/ListPanel";
import { AddTestScoreDialog } from "../AddTestScoreDialog";
import { makeRower } from "../makeRower";
import { PBHistoryPage } from "../PBHistoryPage";
import { PostPage } from "../PostPage";
import { RowerPageV2 } from "./RowerPageV2";
import { firstDirection, sortRoster, type RosterColumn, type RosterRow } from "./rosterTable";
import { RosterTable, type RosterSortState } from "./RosterTableView";
import { LoadError } from "../../shared/LoadError";

interface Loaded {
  compare: CompareData;
  startsOn: WeekStart;
  nextWeek: NextWeekData | null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The coach's Rowers (decision 125): every rowing member as a sortable table, and the chosen rower's
 * page in the panel beside it (or over it on a narrow window). The columns are Compare's four-week figures. */
export function RowersPageV2(
  { clubId, client, now, runner }: { clubId: string; clubName?: string | null; client?: SupabaseClient; now?: Date; runner?: PredictionRunner },
) {
  const navigate = useNavigate();
  const keep = useFilterPath();
  // /rowers/<id>, /rowers/<id>/pb/<test> or /rowers/<id>/post/<session>
  const [openId, subPage, subId] = ((useParams()["*"] ?? "").split("/").map((part) => decodeURIComponent(part)) as (string | undefined)[]);
  const [asOf, setAsOf] = useState(() => now ?? new Date());
  const asOfRef = useRef(asOf);
  asOfRef.current = asOf;
  const period = useMemo(() => weeksPeriod(startOfDay(asOf)), [asOf]);
  const days = useMemo(() => [period.from, period.to], [period]);

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const team = useCoachingTeam(clubId, client);
  const [coachFilter, setCoachFilter] = useCoachFilter();
  const [sort, setSort] = useState<RosterSortState>({ by: "name", dir: "asc" });

  useEffect(() => {
    let current = true;
    setLoaded(null);
    setError(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const startsOn = await loadWeekStart(supabase, clubId);
        const [compare, nextWeek] = await Promise.all([
          loadCompare(supabase, clubId, period, asOf),
          // Who has answered is extra: if it can't be read, the column says it wasn't asked.
          loadNextWeek(supabase, clubId, startsOn, asOf).catch(() => null),
        ]);
        if (current) setLoaded({ compare, startsOn, nextWeek });
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, asOf, period, tries]);

  // A saved test score: the roster is read again, which works the predictions out again with it.
  async function refreshAfterScore() {
    try {
      const compare = await loadCompare(client ?? getSupabase(), clubId, period, asOfRef.current);
      setLoaded((prev) => (prev ? { ...prev, compare } : prev));
    } catch {
      setTries((n) => n + 1);
    }
  }

  const data = loaded?.compare.data ?? null;
  const { predictions, error: predictionError, settledFor } = usePredictions(data, days, runner);
  const holding = loaded !== null && settledFor !== loaded.compare.data;

  const allRows = useMemo<(RosterRow & { squadIds: string[] })[]>(() => {
    if (!loaded || holding) return [];
    const { compare, nextWeek } = loaded;
    const sides = new Map(compare.members.map((m) => [m.id, m.side]));
    const answers = nextWeek ? answersOf(nextWeek) : null;
    return compareRows({ ...compare, predictions, settled: true, period, now: asOf }).map((r) => {
      const end = predictionOn(predictions, r.id, period.to);
      const total = end !== null && isShowable(end) && typeof end.predictedTotalTimeSeconds === "number" ? end.predictedTotalTimeSeconds : null;
      return {
        id: r.id, name: r.name, group: r.group, side: sides.get(r.id) ?? null, cox: r.isCox, squadIds: r.squadIds,
        predicted2kMs: r.isCox || !r.hasErgPosts || total === null ? null : Math.round(total * 1000),
        changeSeconds: r.isCox ? null : r.improved,
        attendance: r.attendance, ergM: r.volumeM, hasErgPosts: r.hasErgPosts,
        answered: answers?.get(r.id) ?? null,
      };
    });
  }, [loaded, holding, predictions, period, asOf]);

  const squads = loaded?.compare.data.squads ?? [];
  // A coach or squad that's gone from the address drops back to everyone.
  const effective = useMemo(
    () => resolveFilter(coachFilter, team.coaches.map((c) => c.id), squads.map((x) => x.id), team.ready, team.myId),
    [coachFilter, team.coaches, squads, team.ready, team.myId],
  );
  const view = useMemo(() => squadsInView(effective, team.squadCoaches, team.myId), [effective, team.squadCoaches, team.myId]);
  const rows = useMemo(() => sortRoster(filterRowers(allRows, view), sort.by, sort.dir), [allRows, view, sort]);

  const onSort = (column: RosterColumn) =>
    setSort((s) => (s.by === column ? { by: column, dir: s.dir === "asc" ? "desc" : "asc" } : { by: column, dir: firstDirection(column) }));

  // The open rower's name, for the header's breadcrumb.
  const openName = openId && loaded && !holding ? loaded.compare.data.profiles.find((p) => p.id === openId)?.display_name ?? null : null;
  const list = (
    <div className="rr-list">
      <div className="cal-head">
        <h1>Rowers</h1>
        <Breadcrumb context={openName} />
        <Link className="cal-head-button" to={links.attendance}>Attendance</Link>
        <Link className="cal-head-button" to="/compare">Compare</Link>
        <Link className="cal-head-button" to="/club#squads">Squads</Link>
      </div>
      {error !== null && (
        <LoadError what="your rowers" detail={error} onRetry={() => { setAsOf(now ?? new Date()); setTries(tries + 1); }} />
      )}
      {!loaded && error === null && <p className="cal-note" aria-busy="true">Loading…</p>}
      {holding && <p className="cal-note" aria-busy="true">Working out predictions…</p>}
      {loaded && !holding && (
        <>
          <CoachFilterBar
            filter={coachFilter} onChange={setCoachFilter} coaches={team.coaches} squads={squads.map((x) => ({ id: x.id, name: x.name }))}
            squadCoaches={team.squadCoaches} myId={team.myId} loaded={team.ready}
        error={team.error} onRetry={team.reload}
          />
          {predictionError && <p className="cal-error" role="alert">{`Predictions couldn’t be worked out. ${predictionError}`}</p>}
          {rows.length === 0 ? (
            <p className="cal-note">{view === null ? "Nobody who rows is in your club yet." : "Nobody is in these squads yet."}</p>
          ) : (
            <RosterTable rows={rows} sort={sort} onSort={onSort} selectedId={openId || null} answersLoaded={loaded.nextWeek !== null} />
          )}
          <p className="cal-note rc-centre">Predictions and flags are worked out from rowers’ erg posts.</p>
        </>
      )}
    </div>
  );

  let panel = null;
  if (openId && loaded && !holding) {
    const selected = loaded.compare.data.profiles.some((p) => p.id === openId)
      ? makeRower(loaded.compare.data, predictions, openId, asOf, loaded.startsOn)
      : null;
    panel = selected ? (
      subPage === "pb" && subId ? (
        <PBHistoryPage key={`${selected.id}/${subId}`} rowerId={selected.id} testKey={subId} clubId={clubId} client={client} now={now} />
      ) : subPage === "post" && subId ? (
        <PostPage key={`${selected.id}/${subId}`} rowerId={selected.id} sessionId={subId} clubId={clubId} client={client} now={now} />
      ) : (
        <>
          <RowerPageV2
            key={selected.id} rower={selected} data={loaded.compare.data} startsOn={loaded.startsOn} asOf={asOf} clubId={clubId} client={client}
            onScoresChanged={refreshAfterScore} runner={runner}
          />
          {subPage === "test" && subId === "new" && (
            <AddTestScoreDialog
              rowerId={selected.id} rowerName={selected.displayName} clubId={clubId} client={client} today={asOf}
              onSaved={refreshAfterScore} onClose={() => navigate(keep(`${links.rower(selected.id)}/tests`))}
            />
          )}
        </>
      )
    ) : (
      <p className="cal-error" role="alert">That rower isn’t in your club.</p>
    );
  }

  return (
    <section className="coach-page rr-page">
      <ListPanel list={list} panel={panel} panelLabel="Rower" onClose={() => navigate(keep(links.rowers))} />
    </section>
  );
}
