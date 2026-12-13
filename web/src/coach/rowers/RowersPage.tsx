import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
import { RowerPage } from "./RowerPage";
import { RowerRow } from "./RowerRow";
import { rosterAttendance } from "./rowersService";

interface Loaded {
  data: RosterData;
  startsOn: WeekStart;
  attendance: Map<string, WorkoutAttendance>;
}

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
  const openId = useParams()["*"] || null;
  // One moment for the whole page: the predictions' day and every "this week" are worked out as of it.
  const [asOf] = useState(() => now ?? new Date());
  const asOfs = useMemo(() => [asOf], [asOf]);

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [squad, setSquad] = useState<string | null>(null);
  const [sort, setSort] = useState<RosterSort>("behindTarget");
  const [filtering, setFiltering] = useState(false);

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

  const { predictions, error: predictionError, pending } = usePredictions(loaded?.data ?? null, asOfs, runner);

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
  // Wide: the rower beside the list is the chosen one, or the first in the current filter; a chosen rower the filter
  // hides gives way to it.
  const visible = rowers.some((r) => r.id === openId);
  const selectedId = wide ? (visible ? openId : rowers[0]?.id ?? null) : openId;
  const selected = cards.find((r) => r.id === selectedId) ?? null;

  const list = (
    <div className="rr-list">
      <div className="cal-head">
        <h1>Rowers</h1>
      </div>
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {!loaded && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {loaded && (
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
          {pending && <p className="cal-note" aria-busy="true">Working out predictions…</p>}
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
  if (loaded && selectedId !== null) {
    detail = selected ? (
      <RowerPage key={selected.id} rower={selected} data={loaded.data} startsOn={loaded.startsOn} asOf={asOf} clubId={clubId} client={client} />
    ) : (
      <p className="cal-error" role="alert">That rower isn’t in your club.</p>
    );
  }

  return (
    <section className="coach-page rr-page">
      <SplitView list={list} detail={detail} onBack={() => navigate(links.rowers)} />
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
