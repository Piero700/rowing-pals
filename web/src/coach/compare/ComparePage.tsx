import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { messageLink } from "../needs/remind";
import { isoDay } from "../predictions/predictionHistory";
import { type PredictionRunner, usePredictions } from "../predictions/usePredictions";
import { dayLabel, parseDay } from "../rules/calendarRules";
import type { ClubTerm } from "../rules/calendarTypes";
import { CompareChart } from "./CompareChart";
import {
  PERIOD_CHOICES, compareRows, overTime, piecesTables, predictionDays, setWorkoutHeading, shownSetWorkout, sortRows,
  termPeriod, weeksPeriod, type Measure, type PeriodChoice, type SortKey,
} from "./compareModel";
import { periodOf, type Period } from "./compareRules";
import { compareTerms, loadCompare, type CompareData } from "./compareService";
import { OverTimeChart } from "./OverTimeChart";
import { PiecesView } from "./PiecesView";
import { SquadTable, type SortState } from "./SquadTable";
import { startOfDay } from "../rules/dates";
import { useVersion } from "../version/VersionContext";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Your dates as a period, or why not. A last day after today is counted to today (and the page says so); a first day
 *  after today, or after the last, is no period. */
function datesPeriod(from: string, to: string, today: Date): { period: Period | null; problem: string | null; clamped: boolean } {
  const a = parseDay(from);
  const b = parseDay(to);
  if (!a || !b) return { period: null, problem: "Choose a first and a last day.", clamped: false };
  if (a > today) return { period: null, problem: "The first day can’t be after today.", clamped: false };
  if (a > b) return { period: null, problem: "Choose a first day on or before the last.", clamped: false };
  return { period: periodOf(a, b > today ? today : b), problem: null, clamped: b > today };
}

/**
 * Compare (spec §2.12, web only), for "who goes in which boat, and who to push": the squad table, the compare chart,
 * the ticked rowers' predicted 2k over time and their pieces on the same set workouts, over 4 weeks, this term or the
 * coach's own dates. The table shows as soon as the squad is read; predictions fill their cells ("…") when they arrive.
 * `?with=<id>` comes in with that rower ticked.
 */
export function ComparePage(
  { clubId, client, now, runner }: { clubId: string; client?: SupabaseClient; now?: Date; runner?: PredictionRunner },
) {
  const isNew = useVersion().version === "new";
  const [moment] = useState(() => now ?? new Date());
  const today = startOfDay(moment);
  const [params] = useSearchParams();
  const withId = params.get("with");
  // Needs you's "See pieces" comes with ?pieces=1: the page opens scrolled to Pieces (once the table is there).
  const wantPieces = params.get("pieces") === "1";

  const [choice, setChoice] = useState<PeriodChoice>("weeks");
  const [terms, setTerms] = useState<ClubTerm[] | null>(null);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [termTries, setTermTries] = useState(0);
  const weeks = weeksPeriod(today);
  const [dates, setDates] = useState({ from: isoDay(weeks.from), to: isoDay(weeks.to) });
  const yours = datesPeriod(dates.from, dates.to, today);
  const period: Period | null =
    choice === "weeks" ? weeks : choice === "term" ? (terms === null ? null : termPeriod(terms, today)) : yours.period;
  const periodKey = period ? `${isoDay(period.from)}..${isoDay(period.to)}` : "";

  const [loaded, setLoaded] = useState<{ key: string; value: CompareData } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [squad, setSquad] = useState<string | null>(null);
  const [sort, setSort] = useState<SortState>({ key: "name", ascending: true });
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(withId ? [withId] : []));
  const [openImproved, setOpenImproved] = useState<string | null>(null);
  const [x, setX] = useState<Measure>("attendance");
  const [y, setY] = useState<Measure>("improved");

  useEffect(() => {
    if (withId) setTicked((t) => (t.has(withId) ? t : new Set([...t, withId])));
  }, [withId]);

  useEffect(() => {
    let current = true;
    setTermsError(null);
    compareTerms(client ?? getSupabase(), clubId).then(
      (t) => { if (current) setTerms(t); },
      (e: unknown) => { if (current) setTermsError(`Couldn’t load your club’s terms. ${message(e)}`.trim()); },
    );
    return () => { current = false; };
  }, [client, clubId, termTries]);

  // Only the latest load applies: a slower answer for an earlier period or try is dropped.
  useEffect(() => {
    if (period === null) return;
    let current = true;
    setError(null);
    loadCompare(client ?? getSupabase(), clubId, period, moment).then(
      (value) => { if (current) setLoaded({ key: periodKey, value }); },
      (e: unknown) => { if (current) setError(`Couldn’t load your rowers. ${message(e)}`.trim()); },
    );
    return () => { current = false; };
  }, [client, clubId, periodKey, tries]); // eslint-disable-line react-hooks/exhaustive-deps

  const fresh = loaded !== null && loaded.key === periodKey ? loaded.value : null;
  const days = useMemo(() => (period ? predictionDays(period) : []), [periodKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { predictions, error: predictionError, settledFor } = usePredictions(fresh?.data ?? null, days, runner);
  const settled = fresh !== null && settledFor === fresh.data;

  const scrolledToPieces = useRef(false);
  useEffect(() => {
    if (!wantPieces || fresh === null || scrolledToPieces.current) return;
    scrolledToPieces.current = true;
    document.getElementById("cmp-pieces")?.scrollIntoView?.({ block: "start" });
  }, [wantPieces, fresh]);

  const rows = useMemo(
    () => (fresh && period ? compareRows({ ...fresh, predictions, settled, period, now: moment }) : []),
    [fresh, predictions, settled, periodKey, moment], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const squads = fresh?.data.squads ?? [];
  const activeSquad = squad !== null && squads.some((s) => s.id === squad) ? squad : null;
  const shown = useMemo(
    () => sortRows(rows.filter((r) => activeSquad === null || r.squadIds.includes(activeSquad)), sort.key, sort.ascending),
    [rows, activeSquad, sort],
  );
  const tickedRows = rows.filter((r) => ticked.has(r.id));
  const heading = fresh && period ? setWorkoutHeading(shownSetWorkout(fresh.reads, period)) : "Set workout";

  const onSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, ascending: !s.ascending } : { key, ascending: true }));
  const onTick = (id: string) => setTicked((t) => {
    const next = new Set(t);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const periodTabs = (
    <div className="cmp-period" role="group" aria-label="Period">
      {PERIOD_CHOICES.map((c) => (
        <button key={c.id} type="button" className="cmp-seg" aria-pressed={choice === c.id} onClick={() => setChoice(c.id)}>{c.label}</button>
      ))}
    </div>
  );

  return (
    <section className="coach-page cmp-page">
      <header className="cmp-head">
        <div className="cmp-head-text">
          <h1>Compare</h1>
          <p className="cmp-subtitle">Every rower in one table · sort any column · tick rowers to compare or crew</p>
        </div>
        {/* The New version keeps the title alone in the header; the period's tabs join the filters in the toolbar row. */}
        {!isNew && periodTabs}
      </header>

      <div className={isNew ? "cmp-filters cmp-toolbar" : "cmp-filters"}>
        {isNew && periodTabs}
        <label className="cmp-field">
          <span className="cmp-field-label">Squad</span>
          <select className="cmp-select" value={activeSquad ?? ""} onChange={(e) => setSquad(e.target.value === "" ? null : e.target.value)}>
            <option value="">All squads</option>
            {squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {choice === "dates" && (
          <>
            <label className="cmp-field">
              <span className="cmp-field-label">From</span>
              <input type="date" className="cmp-select num" value={dates.from} max={isoDay(today)} onChange={(e) => setDates({ ...dates, from: e.target.value })} />
            </label>
            <label className="cmp-field">
              <span className="cmp-field-label">To</span>
              <input type="date" className="cmp-select num" value={dates.to} onChange={(e) => setDates({ ...dates, to: e.target.value })} />
            </label>
          </>
        )}
      </div>

      {choice === "dates" && yours.problem && <p className="cal-error" role="alert">{yours.problem}</p>}
      {choice === "dates" && yours.clamped && <p className="cal-note num">{`Counted to today, ${dayLabel(today)}: nothing after today is in yet.`}</p>}
      {choice === "term" && termsError && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{termsError}</p>
          <button type="button" className="cal-text-button" onClick={() => setTermTries(termTries + 1)}>Try again</button>
        </div>
      )}
      {choice === "term" && terms !== null && period === null && (
        <p className="cal-note">Your club has no term yet. Add one in <Link to="/club">Club</Link> → Season.</p>
      )}
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {((period !== null && !fresh) || (choice === "term" && terms === null && !termsError)) && !error && <p className="cal-note" aria-busy="true">Loading…</p>}

      {fresh && period && (
        <>
          {fresh.readsError && <p className="cal-error" role="alert">{`Attendance and set workouts couldn’t be loaded. ${fresh.readsError}`}</p>}
          {predictionError && <p className="cal-error" role="alert">{`Predictions couldn’t be worked out. ${predictionError}`}</p>}
          {!settled && !predictionError && <p className="cal-note" aria-busy="true">Working out predictions…</p>}
          {shown.length === 0 ? (
            <p className="cal-note">{activeSquad === null ? "Nobody who rows is in your club yet." : "Nobody is in this squad yet."}</p>
          ) : (
            <SquadTable rows={shown} sort={sort} onSort={onSort} ticked={ticked} onTick={onTick} period={period} setWorkoutHeading={heading}
              openImproved={openImproved} onImproved={(id) => setOpenImproved(openImproved === id ? null : id)} predictions={predictions} data={fresh.data} />
          )}
          <div className="cmp-actions">
            <strong className="num">{`${tickedRows.length} ticked`}</strong>
            {tickedRows.length > 0 && (
              <>
                <Link className={isNew ? "cmp-button cmp-button-primary d-primary" : "cmp-button cmp-button-primary"} to={links.crewWith(tickedRows.map((r) => r.id))}>Crew a boat with these</Link>
                <a className="cmp-button" href={messageLink(tickedRows.map((r) => r.firstName))} target="_blank" rel="noopener noreferrer">Message them</a>
                <button type="button" className="cmp-button" onClick={() => setTicked(new Set())}>Clear</button>
              </>
            )}
          </div>
          <CompareChart rows={shown} x={x} y={y} onX={setX} onY={setY} ticked={ticked} onTick={onTick} pending={!settled && !predictionError} />
          <OverTimeChart lines={overTime(tickedRows, predictions, days)} days={days} pending={!settled && tickedRows.length > 0 && !predictionError} />
          <PiecesView tables={piecesTables(fresh.reads, period, tickedRows)} tickedCount={tickedRows.length} />
        </>
      )}
    </section>
  );
}
