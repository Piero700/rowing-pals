import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { loadNextWeek, loadWeekStart } from "../../calendar/calendarService";
import { links } from "../../calendar/calendarLinks";
import type { NextWeekData } from "../../calendar/calendarTypes";
import { compareRows, freeSlot, lineDays, overTime, predictionDays, weeklyDays } from "../../compare/compareModel";
import type { Period } from "../../compare/compareRules";
import { loadCompare, type CompareData } from "../../compare/compareService";
import { OverTimeChart } from "../../compare/OverTimeChart";
import { answersOf } from "../../needs/needsYouRules";
import type { SquadPredictions } from "../../predictions/computePredictions";
import { isoDay } from "../../predictions/predictionHistory";
import { type PredictionRunner, usePredictions } from "../../predictions/usePredictions";
import type { WeekStart } from "../../rules/calendarRules";
import { startOfDay } from "../../rules/dates";
import { Breadcrumb } from "../../shared/Breadcrumb";
import { CoachFilterBar, FilterChip } from "../../shared/CoachFilterBar";
import { filterRowers, resolveFilter, squadsInView } from "../../shared/coachFilter";
import { downloadText } from "../../shared/downloadText";
import { LoadError } from "../../shared/LoadError";
import { useCoachFilter, useFilterPath } from "../../shared/useCoachFilter";
import { useCoachingTeam } from "../../shared/useCoachingTeam";
import { ListPanel } from "../../shell/ListPanel";
import { GROUP_NAMES } from "../../rules/rowerGroup";
import { AddTestScoreDialog } from "../AddTestScoreDialog";
import { makeRower } from "../makeRower";
import { PBHistoryPage } from "../PBHistoryPage";
import { PostPage } from "../PostPage";
import { ColumnsMenu } from "./ColumnsMenu";
import { ComparePanel } from "./ComparePanel";
import { readHidden, saveHidden } from "./rosterColumns";
import { availableColumns, categoryOptions, firstDirection, inCategory, rosterCsv, sortRoster, type RosterColumn, type RosterRow } from "./rosterTable";
import { MissingSafetyChip, RosterSafetyActions } from "../../safety/RosterSafety";
import { missesAny, rowSafety } from "../../safety/safetyRules";
import { useClubSafety } from "../../safety/useClubSafety";
import { RosterTable, type RosterSortState } from "./RosterTableView";
import { RosterToolbar } from "./RosterToolbar";
import { RowerPageV2 } from "./RowerPageV2";
import { TrendBreakdown } from "./TrendBreakdown";
import { useRosterPeriod } from "./useRosterPeriod";

interface Loaded {
  /** The period it was read for. */
  key: string;
  period: Period;
  /** How headings name it: "4 wks". */
  name: string;
  compare: CompareData;
  startsOn: WeekStart;
  nextWeek: NextWeekData | null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");
const NO_PREDICTIONS: SquadPredictions = new Map();

/** The coach's Rowers (decision 130, with Compare in it): every rowing member as a sortable table over a chosen period, a
 * chart of predicted 2k for the rowers ticked, and the chosen rower's page in the panel beside it (or over it on a
 * narrow window). */
export function RowersPageV2(
  { clubId, client, now, runner }: { clubId: string; clubName?: string | null; client?: SupabaseClient; now?: Date; runner?: PredictionRunner },
) {
  const navigate = useNavigate();
  const keep = useFilterPath();
  // /rowers/<id>, /rowers/<id>/pb/<test> or /rowers/<id>/post/<session>
  const [openId, subPage, subId] = ((useParams()["*"] ?? "").split("/").map((part) => decodeURIComponent(part)) as (string | undefined)[]);
  const [params, setParams] = useSearchParams();
  const withId = params.get("with");
  const [asOf, setAsOf] = useState(() => now ?? new Date());
  const today = startOfDay(asOf);
  const period = useRosterPeriod(clubId, client, today);

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const team = useCoachingTeam(clubId, client);
  // Safety and what people owe (decision 137): hidden until the database has them, and for anyone who can't see them.
  const club = useClubSafety(clubId, client);
  const safety = club.safety;
  const [coachFilter, setCoachFilter] = useCoachFilter();
  const [sort, setSort] = useState<RosterSortState>({ by: "name", dir: "asc" });
  const [hidden, setHidden] = useState(readHidden);
  const [openTrend, setOpenTrend] = useState<string | null>(null);
  // Each ticked rower and their line's colour, which stays theirs as others come and go.
  const [ticked, setTicked] = useState<ReadonlyMap<string, number>>(new Map());

  // Compare this rower (?with=): they are ticked once and it leaves the address, so clearing the ticks is for good.
  const [showChartFor, setShowChartFor] = useState<string | null>(null);
  useEffect(() => {
    if (!withId) return;
    setTicked((t) => (t.has(withId) ? t : new Map(t).set(withId, freeSlot(t.values()))));
    setShowChartFor(withId);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("with");
      return next;
    }, { replace: true });
  }, [withId]); // eslint-disable-line react-hooks/exhaustive-deps

  const read = (p: Period) => loadCompare(client ?? getSupabase(), clubId, p, asOf, predictionDays(p, today)[0]);

  // Only the latest read applies. What was loaded before stays until it arrives, for the rower's page in the panel.
  useEffect(() => {
    const p = period.period;
    setError(null);
    if (p === null) return;
    let current = true;
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const startsOn = await loadWeekStart(supabase, clubId);
        const [compare, nextWeek] = await Promise.all([
          read(p),
          // Who has answered is extra: if it can't be read, the column says so.
          loadNextWeek(supabase, clubId, startsOn, asOf).catch(() => null),
        ]);
        if (current) setLoaded({ key: period.key, period: p, name: period.name, compare, startsOn, nextWeek });
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, asOf, period.key, tries]); // eslint-disable-line react-hooks/exhaustive-deps

  // A saved test score: the roster is read again, which works the predictions out again with it.
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
  const [scoresVersion, setScoresVersion] = useState(0);
  async function refreshAfterScore() {
    setScoresVersion((n) => n + 1);
    const before = loadedRef.current;
    if (!before) return;
    try {
      const compare = await read(before.period);
      // A period picked meanwhile has its own read.
      setLoaded((now) => (now && now.key === before.key ? { ...now, compare } : now));
    } catch {
      setTries((n) => n + 1);
    }
  }

  const days = useMemo(() => (loaded ? predictionDays(loaded.period, startOfDay(asOf)) : []), [loaded, asOf]);
  const { predictions: worked, error: predictionError, settledFor } = usePredictions(loaded?.compare.data ?? null, days, runner);
  const settled = loaded !== null && settledFor === loaded.compare.data;
  const predictions = settled && predictionError === null ? worked : NO_PREDICTIONS;
  // The rower's page keeps what it last had while a new period is read, so a note being typed there is never lost.
  const shownRef = useRef<{ loaded: Loaded; predictions: SquadPredictions; failed: boolean } | null>(null);
  if (settled) shownRef.current = { loaded, predictions, failed: predictionError !== null };
  const shown = shownRef.current;

  const fresh = loaded !== null && loaded.key === period.key ? loaded : null;
  const allRows = useMemo<RosterRow[]>(() => {
    if (!loaded) return [];
    const answers = loaded.nextWeek ? answersOf(loaded.nextWeek) : null;
    const categories = new Map(loaded.compare.data.profiles.map((p) => [p.id, p.category]));
    return compareRows({ ...loaded.compare, predictions, period: loaded.period, now: asOf }).map((r) => ({
      ...r,
      answered: answers?.get(r.id) ?? null,
      safety: safety ? rowSafety(r.id, categories.get(r.id), safety.details, safety.rules) : null,
      owesP: safety?.owed ? safety.owed.get(r.id) ?? 0 : null,
    }));
  }, [loaded, predictions, asOf, safety]);

  const squads = loaded?.compare.data.squads ?? [];
  // A coach or squad that's gone from the address drops back to everyone.
  const effective = useMemo(
    () => resolveFilter(coachFilter, team.coaches.map((c) => c.id), squads.map((x) => x.id), team.ready, team.myId),
    [coachFilter, team.coaches, squads, team.ready, team.myId],
  );
  const view = useMemo(() => squadsInView(effective, team.squadCoaches, team.myId), [effective, team.squadCoaches, team.myId]);
  const categories = useMemo(() => categoryOptions(allRows), [allRows]);
  const category = categories.find((c) => c.id === params.get("group"))?.id ?? "all";
  const missingOn = safety !== null && params.get("missing") === "safety";
  const inView = useMemo(() => inCategory(filterRowers(allRows, view), category), [allRows, view, category]);
  const missingRows = useMemo(() => inView.filter((r) => r.safety && missesAny(r.safety.missing)), [inView]);
  const rows = useMemo(() => sortRoster(missingOn ? missingRows : inView, sort.by, sort.dir), [inView, missingRows, missingOn, sort]);

  const available = availableColumns({ safety: safety !== null, owes: safety?.owed != null });
  const columns = available.filter((c) => !hidden.has(c));
  const pickMissing = (on: boolean) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (on) next.set("missing", "safety");
    else next.delete("missing");
    return next;
  });
  const onSort = (column: RosterColumn) =>
    setSort((s) => (s.by === column ? { by: column, dir: s.dir === "asc" ? "desc" : "asc" } : { by: column, dir: firstDirection(column) }));
  const pickCategory = (id: string) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (id === "all") next.delete("group");
    else next.set("group", id);
    return next;
  });
  const onTick = (id: string) => setTicked((t) => {
    const next = new Map(t);
    if (!next.delete(id)) next.set(id, freeSlot(t.values()));
    return next;
  });

  // The chart: the ticked rowers, or with nobody ticked the open rower, or the first in the table with a line to draw.
  const tickedRows = allRows.filter((r) => ticked.has(r.id));
  const chartDays = useMemo(() => (fresh ? weeklyDays(fresh.period.from, fresh.period.to) : []), [fresh]);
  const lines = useMemo(() => {
    if (!fresh) return [];
    const line = (r: RosterRow, slot: number) => overTime(r, slot, predictions, chartDays, fresh.compare.data.twoKs);
    if (tickedRows.length > 0) return tickedRows.map((r) => line(r, ticked.get(r.id) ?? 0));
    const withPoints = (least: number) => rows.find((r) => line(r, 0).points.length >= least);
    const one = rows.find((r) => r.id === openId) ?? withPoints(2) ?? withPoints(1);
    return one ? [line(one, 0)] : [];
  }, [fresh, predictions, chartDays, rows, ticked, openId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Compare this rower: once the chart is drawn, it is brought into view.
  useEffect(() => {
    if (!showChartFor || !fresh || !settled) return;
    setShowChartFor(null);
    const chart = document.getElementById("rowers-chart");
    chart?.scrollIntoView?.({ block: "nearest" });
    chart?.focus({ preventScroll: true });
  }, [showChartFor, fresh, settled]);

  // A column that couldn't be read would be empty in the file, as if there were nothing to say.
  const answersMissing = fresh !== null && fresh.nextWeek === null && columns.includes("answered");
  const canExport = fresh !== null && settled && predictionError === null && fresh.compare.readsError === null && !answersMissing && rows.length > 0;
  const exportCsv = () =>
    downloadText(`rowers-${isoDay(asOf)}.csv`, rosterCsv(rows, columns, period.name, lineDays(asOf)), "text/csv;charset=utf-8");

  // The open rower's name, for the header's breadcrumb.
  const openName = openId && shown ? shown.loaded.compare.data.profiles.find((p) => p.id === openId)?.display_name ?? null : null;
  const list = (
    <div className="rr-list">
      <div className="cal-head">
        <h1>Rowers</h1>
        <Breadcrumb context={openName} />
        <Link className="cal-head-button" to={links.attendance}>Attendance</Link>
        <Link className="cal-head-button" to="/club#squads">Squads</Link>
      </div>
      <RosterToolbar period={period} today={today} actions={(
        <>
          <ColumnsMenu hidden={hidden} available={available} onChange={(next) => { setHidden(next); saveHidden(next); }} />
          <button type="button" className="cal-head-button" disabled={!canExport} onClick={exportCsv}>Export CSV</button>
        </>
      )}>
        <CoachFilterBar
          filter={coachFilter} onChange={setCoachFilter} coaches={team.coaches} squads={squads.map((x) => ({ id: x.id, name: x.name }))}
          squadCoaches={team.squadCoaches} myId={team.myId} loaded={team.ready && loaded !== null} error={team.error} onRetry={team.reload}
        />
        <FilterChip label="Category" value={category} options={categories} onPick={pickCategory} />
        {safety && <MissingSafetyChip on={missingOn} count={missingRows.length} onChange={pickMissing} />}
      </RosterToolbar>
      {club.error !== null && <LoadError what="safety details" detail={club.error} onRetry={club.reload} />}
      {error !== null && (
        <LoadError what="your rowers" detail={error} onRetry={() => { setAsOf(now ?? new Date()); setTries(tries + 1); }} />
      )}
      {((period.period !== null && !fresh && error === null) || period.termsLoading) && <p className="cal-note" aria-busy="true">Loading…</p>}
      {fresh && (
        <>
          {fresh.compare.readsError && <p className="cal-error" role="alert">{`Attendance couldn’t be loaded. ${fresh.compare.readsError}`}</p>}
          {answersMissing && <LoadError what="who has answered next week" onRetry={() => setTries(tries + 1)} />}
          {predictionError && <p className="cal-error" role="alert">{`Predictions couldn’t be worked out. ${predictionError}`}</p>}
          {!settled && <p className="cal-note" aria-busy="true">Working out predictions…</p>}
          {rows.length === 0 ? (
            <p className="cal-note">{allRows.length === 0 ? "Nobody who rows is in your club yet." : missingOn && inView.length > 0 ? "Everyone has the safety details they need." : "Nobody matches these filters."}</p>
          ) : (
            <RosterTable
              rows={rows} columns={columns} sort={sort} onSort={onSort} selectedId={openId || null} ticked={new Set(ticked.keys())} onTick={onTick}
              periodName={period.name} pending={!settled} failed={predictionError !== null} openTrend={openTrend} onTrend={(id) => setOpenTrend(openTrend === id ? null : id)}
              breakdown={(r) => <TrendBreakdown row={r} period={fresh.period} predictions={predictions} data={fresh.compare.data} />}
              attendanceLoaded={fresh.compare.readsError === null} answersLoaded={fresh.nextWeek !== null}
            />
          )}
          {safety && allRows.length > 0 && (
            <RosterSafetyActions
              missing={missingOn ? rows.map((r) => ({ firstName: r.firstName, missing: r.safety!.missing })) : null}
              people={inView.map((r) => ({ id: r.id, name: r.name, group: GROUP_NAMES[r.group] }))}
              ticked={[...ticked.keys()].filter((id) => inView.some((r) => r.id === id))}
              canManage={safety.access.canManage} today={asOf} client={client} onRecorded={club.reload}
            />
          )}
          {allRows.length > 0 && (
            <div className="rt-chart-row">
              {predictionError === null && <OverTimeChart lines={lines} days={chartDays} pending={!settled} />}
              <ComparePanel ticked={tickedRows} onClear={() => setTicked(new Map())} />
            </div>
          )}
          <p className="cal-note rc-centre">Predictions and flags are worked out from rowers’ erg posts.</p>
        </>
      )}
    </div>
  );

  let panel = null;
  if (openId && shown) {
    const { compare, startsOn } = shown.loaded;
    const openRow = allRows.find((r) => r.id === openId);
    const selected = compare.data.profiles.some((p) => p.id === openId)
      ? makeRower(compare.data, shown.predictions, openId, asOf, startsOn)
      : null;
    panel = selected ? (
      subPage === "pb" && subId ? (
        <PBHistoryPage key={`${selected.id}/${subId}`} rowerId={selected.id} testKey={subId} clubId={clubId} client={client} now={now} />
      ) : subPage === "post" && subId ? (
        <PostPage key={`${selected.id}/${subId}`} rowerId={selected.id} sessionId={subId} clubId={clubId} client={client} now={now} />
      ) : (
        <>
          <RowerPageV2
            key={selected.id} rower={selected} data={compare.data} startsOn={startsOn} asOf={asOf} clubId={clubId} client={client}
            onScoresChanged={refreshAfterScore} scoresVersion={scoresVersion} predictionsFailed={shown.failed} team={team}
            attended={openRow && loaded?.compare.readsError === null ? { period: loaded.name, count: openRow.attendance } : null}
            safety={safety} safetyLoading={safety === null && !club.hidden && club.error === null} category={compare.data.profiles.find((p) => p.id === selected.id)?.category ?? null} onSafetyChanged={club.reload}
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
