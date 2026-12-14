import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { loadWeekStart } from "../calendar/calendarService";
import { links } from "../calendar/calendarLinks";
import { type PredictionRunner, usePredictions } from "../predictions/usePredictions";
import { loadRosterData, type RosterData } from "../predictions/rosterData";
import type { WeekStart } from "../rules/calendarRules";
import type { WorkoutAttendance } from "../rules/calendarTypes";
import * as Rules from "../rules/coachingRules";
import type { CoachRower, RosterSort } from "../rules/coachingRules";
import { SplitView } from "../shell/SplitView";
import { useWide } from "../shell/useWide";
import { makeRower } from "./makeRower";
import { RosterFilters } from "./RosterFilters";
import { PBHistoryPage } from "./PBHistoryPage";
import { AddTestScoreDialog } from "./AddTestScoreDialog";
import { PostPage } from "./PostPage";
import { RowerPage } from "./RowerPage";
import { RowerRow } from "./RowerRow";
import { rosterAttendance } from "./rowersService";

interface Loaded {
  data: RosterData;
  startsOn: WeekStart;
  attendance: Map<string, WorkoutAttendance>;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The coach's Rowers (CoachRowers; decisions 39, 43, 62, 67): every rowing member with this week against their target,
 *  their 2k and prediction, attendance and flags, filtered by squad and sorted from one button. On a laptop the rower's
 *  page opens beside the list (the first in the current filter until one is chosen); on a narrow window it takes over
 *  from the list, with Back. */
export function RowersPage(
  { clubId, clubName, client, now, runner }:
  { clubId: string; clubName?: string | null; client?: SupabaseClient; now?: Date; runner?: PredictionRunner },
) {
  const navigate = useNavigate();
  // /rowers/<id>, /rowers/<id>/pb/<test> or /rowers/<id>/post/<session>
  const [openId, subPage, subId] = ((useParams()["*"] ?? "").split("/").map((part) => decodeURIComponent(part)) as (string | undefined)[]);
  // One moment for the whole page: the predictions' day and every "this week" are worked out as of it. It moves on when the
  // tab is shown again on a later day, and on Try again (as Needs you's "today" does).
  const [asOf, setAsOf] = useState(() => now ?? new Date());
  const asOfRef = useRef(asOf);
  asOfRef.current = asOf;
  const asOfs = useMemo(() => [asOf], [asOf]);

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [squad, setSquad] = useState<string | null>(null);
  const [sort, setSort] = useState<RosterSort>("behindTarget");
  const [filtering, setFiltering] = useState(false);

  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== "visible") return;
      const moment = now ?? new Date();
      if (startOfDay(moment).getTime() !== startOfDay(asOfRef.current).getTime()) setAsOf(moment);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [now]);

  // Only the latest load applies: a slower answer from an earlier try is dropped.
  useEffect(() => {
    let current = true;
    setLoaded(null);
    setError(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const [startsOn, data, attendance] = await Promise.all([
          loadWeekStart(supabase, clubId),
          loadRosterData(supabase, clubId, asOf),
          // Attendance is extra: if it can't be read, the list still shows.
          rosterAttendance(supabase, clubId, asOf).catch(() => new Map<string, WorkoutAttendance>()),
        ]);
        if (current) setLoaded({ data, startsOn, attendance });
      } catch (e) {
        if (current) setError(`Couldn’t load your rowers. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, asOf, tries]);

  // A saved test score: the roster is read again, which works the predictions out again with it (the page holds, as on
  // load, until they are done, then shows the rower with the score and their new prediction).
  async function refreshAfterScore() {
    try {
      const data = await loadRosterData(client ?? getSupabase(), clubId, asOfRef.current);
      setLoaded((prev) => (prev ? { ...prev, data } : prev));
    } catch {
      setTries((n) => n + 1); // the full load shows its own error if the read still fails
    }
  }

  const { predictions, error: predictionError, settledFor } = usePredictions(loaded?.data ?? null, asOfs, runner);

  const cards = useMemo<CoachRower[]>(
    () => (loaded ? loaded.data.profiles.map((p) => makeRower(loaded.data, predictions, p.id, asOf, loaded.startsOn)) : []),
    [loaded, predictions, asOf],
  );
  const squads = loaded?.data.squads ?? [];
  // A squad that's gone drops back to everyone.
  const activeSquad = squad !== null && squads.some((s) => s.id === squad) ? squad : null;
  const attendance = loaded?.attendance ?? new Map<string, WorkoutAttendance>();
  const rowers = useMemo(() => Rules.sorted(Rules.filtered(cards, activeSquad), sort, attendance), [cards, activeSquad, sort, attendance]);

  const squadName = squads.find((s) => s.id === activeSquad)?.name ?? "All squads";
  const behind = rowers.filter(Rules.isBehindTarget).length;
  const flagged = rowers.filter((r) => r.flags.length > 0).length;
  const shown = Rules.attendancePercent(Rules.totalAttendance(rowers.flatMap((r) => (attendance.has(r.id) ? [attendance.get(r.id) as WorkoutAttendance] : []))));

  const wide = useWide();
  // Wide: the rower beside the list is the chosen one, or the first in the current filter when none is chosen.
  // A rower in the address that isn't in the club never falls back to the first: it says so.
  // One the filter hides gives way to the first, as before; one that is nobody's isn't replaced by anyone.
  const hidden = cards.some((r) => r.id === openId) && !rowers.some((r) => r.id === openId);
  const selectedId = wide ? (!openId || (hidden && !subPage) ? rowers[0]?.id ?? null : openId) : openId || null;
  const selected = cards.find((r) => r.id === selectedId) ?? null;
  // The cards wait for the first predictions, so no rower shows (or is picked first) before they are in; if the run
  // fails the list shows with the error.
  const holding = loaded !== null && settledFor !== loaded.data;

  const list = (
    <div className="rr-list">
      <div className="cal-head">
        <h1>Rowers</h1>
        <Link className="cal-head-button" to="/club#squads">Squads</Link>
      </div>
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => { setAsOf(now ?? new Date()); setTries(tries + 1); }}>Try again</button>
        </div>
      )}
      {!loaded && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {holding && <p className="cal-note" aria-busy="true">Working out predictions…</p>}
      {loaded && !holding && (
        <>
          <button type="button" className="rr-filter" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}>
            {`${squadName} · ${Rules.SORT_LABELS[sort]}`}
          </button>
          {filtering && (
            <RosterFilters squads={squads} rowerCount={cards.length} squad={activeSquad} sort={sort}
              onApply={(s, o) => { setSquad(s); setSort(o); }} onClose={() => setFiltering(false)} />
          )}
          <div className="rr-stats">
            <Stat value={String(behind)} label="behind target" />
            <Stat value={String(flagged)} label="flagged" />
            {shown !== null && <Stat value={`${shown}%`} label="attendance" />}
          </div>
          <h2 className="rc-section num">{`This week · ${rowers.length} rower${rowers.length === 1 ? "" : "s"}`}</h2>
          {predictionError && <p className="cal-error" role="alert">{`Predictions couldn’t be worked out. ${predictionError}`}</p>}
          {rowers.length === 0 ? (
            <p className="cal-note">{activeSquad === null ? `Nobody who rows is in ${clubName ?? "your club"} yet.` : "Nobody is in this squad yet."}</p>
          ) : (
            <ul className="rr-cards">
              {rowers.map((rower) => (
                <li key={rower.id}>
                  <RowerRow rower={rower} attendance={attendance.get(rower.id)} selected={rower.id === selectedId && wide} />
                </li>
              ))}
            </ul>
          )}
          <p className="cal-note rc-centre">Predictions and flags come from the Pace Engine.</p>
        </>
      )}
    </div>
  );

  let detail = null;
  if (loaded && !holding && selectedId !== null) {
    detail = selected ? (
      subPage === "pb" && subId ? (
        <PBHistoryPage key={`${selected.id}/${subId}`} rowerId={selected.id} testKey={subId} clubId={clubId} client={client} now={now} />
      ) : subPage === "post" && subId ? (
        <PostPage key={`${selected.id}/${subId}`} rowerId={selected.id} sessionId={subId} clubId={clubId} client={client} now={now} />
      ) : (
        <>
          <RowerPage key={selected.id} rower={selected} data={loaded.data} startsOn={loaded.startsOn} asOf={asOf} clubId={clubId} client={client} onScoresChanged={refreshAfterScore} />
          {subPage === "test" && subId === "new" && (
            <AddTestScoreDialog
              rowerId={selected.id} rowerName={selected.displayName} clubId={clubId} client={client} today={asOf}
              onSaved={refreshAfterScore} onClose={() => navigate(links.rower(selected.id))}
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
      <SplitView list={list} detail={detail} onBack={() => navigate(subPage && selectedId ? links.rower(selectedId) : links.rowers)} />
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rr-stat">
      <div className="rr-stat-value num">{value}</div>
      <div className="rc-meta">{label}</div>
    </div>
  );
}
