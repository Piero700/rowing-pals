import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase } from "../../lib/supabase";
import { NEEDS } from "../tokens";
import { defaultRunner, usePredictions, type PredictionRunner } from "../predictions/usePredictions";
import type { RosterData } from "../predictions/rosterData";
import {
  answerLines, attendanceLines, boatLines, fasterTally, progressDays, progressLines, registerLines, type NeedLine, type NeedsWeekData, type ProgressStatus,
} from "./needsYouRules";
import { loadNeedsProgress, loadNeedsWeek } from "./needsYouService";
import { loadClubNeeds } from "./clubNeedsService";
import { loadFollowUpsDone, setFollowUpsDone, type FollowUpDone } from "./followUpDoneService";
import { needsDoing, type NeedsDoing } from "./needsDoing";
import { squadAttendance, squadErgMetres } from "./squadTotals";
import { dayText, parseDay, type Totals } from "../rules/calendarRules";
import { startOfDay } from "../rules/dates";
import { resolveFilter, squadsInView, type CoachFilter } from "../shared/coachFilter";
import { useCoachFilter } from "../shared/useCoachFilter";
import { useCoachingTeam, type CoachingTeam } from "../shared/useCoachingTeam";

/** What "Squad · last 4 weeks" shows for the rowers in view; a part is null until it is known, or if it can't be. */
export interface SquadTotals {
  rowers: number;
  attendance: Totals;
  ergMetres: number | null;
  /** Of the rowers with a prediction at both ends, how many are faster. */
  trend: { faster: number; counted: number } | null;
}

export interface NeedsYou {
  /** Null until the first load answers, and with no club. */
  data: NeedsWeekData | null;
  error: string | null;
  today: Date;
  /** How the progress lines (no faster, no erg posts) stand, and a note when they are held or partly missing. */
  progress: { status: ProgressStatus; note: string | null };
  /** Every line whose reason is true now, for the week on show and the next; null until they are loaded. */
  lines: NeedLine[] | null;
  /** The club's coaches, squads and assignments, read once for the shell. */
  team: CoachingTeam;
  done: ReadonlyMap<string, FollowUpDone>;
  /** Ticks lines for every coach, or brings them back. Throws the database's own words. */
  tick: (lines: readonly NeedLine[], done: boolean) => Promise<void>;
  /** The four-week totals of these rowers (everyone's for null). */
  totalsFor: (rowerIds: ReadonlySet<string> | null) => SquadTotals | null;
  /** The week the lines are about: the one holding this day, or this week for null. */
  showWeek: (day: Date | null) => void;
  /** Reads the week's lines again, as a register or boats may just have been saved. The 2k predictions, which are slow, run
   * again only when they are no longer fresh, or with `force` (Try again). */
  refresh: (force?: boolean) => void;
}

const NO_TEAM: CoachingTeam = {
  ready: false, myId: "", canManage: false, coaches: [], people: new Map(), squads: [], squadCoaches: new Map(), followUps: new Map(), squadsOf: () => [], error: null, reload: () => {},
};

const NONE: NeedsYou = {
  data: null, error: null, today: new Date(), progress: { status: "loading", note: null }, lines: null, team: NO_TEAM, done: new Map(), tick: async () => {},
  totalsFor: () => null, showWeek: () => {}, refresh: () => {},
};

const Ctx = createContext<NeedsYou>(NONE);
export const useNeedsYou = (): NeedsYou => useContext(Ctx);

/** The address's filter as it applies, and Needs doing under it: what the page lists and the side bar counts. */
export function useNeedsDoing(): { filter: CoachFilter; view: Set<string> | null; doing: NeedsDoing | null } {
  const { lines, team, done } = useNeedsYou();
  const [asked] = useCoachFilter();
  const filter = useMemo(
    () => resolveFilter(asked, team.coaches.map((c) => c.id), team.squads.map((x) => x.id), team.ready, team.myId),
    [asked, team],
  );
  const view = useMemo(() => squadsInView(filter, team.squadCoaches, team.myId), [filter, team]);
  const doing = useMemo(
    () => (lines && team.ready ? needsDoing({ lines, view, pickedSquad: filter.squad !== "all", squadsOf: team.squadsOf, followUps: team.followUps, done, myId: team.myId }) : null),
    [lines, view, filter, team, done],
  );
  return { filter, view, doing };
}

/** Loads This week's lines once for the whole shell, so the side bar's number and the page agree. Only the answer to
 * the latest request applies. */
export function NeedsYouProvider(
  { clubId, client, now, runner = defaultRunner, children }:
  { clubId: string | null; client?: SupabaseClient; now?: Date; runner?: PredictionRunner; children: ReactNode },
) {
  const [today, setToday] = useState(() => startOfDay(now ?? new Date()));
  const [data, setData] = useState<NeedsWeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The progress lines' own read and prediction run: a failure of either never hides the week's lines.
  const [roster, setRoster] = useState<RosterData | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const progressRequest = useRef(0);
  const todayRef = useRef(today);
  todayRef.current = today;
  const request = useRef(0);
  const loadedAt = useRef<number | null>(null);
  const inFlight = useRef(false);
  const team = useCoachingTeam(clubId, client);
  const [done, setDone] = useState<ReadonlyMap<string, FollowUpDone>>(new Map());
  const doneRequest = useRef(0);
  // The week on show as "YYYY-MM-DD", or null for this one; the page showing another week says so.
  const [shown, setShown] = useState<string | null>(null);

  const loadDone = useCallback(async () => {
    if (!clubId) return;
    const mine = ++doneRequest.current;
    try {
      const found = await loadFollowUpsDone(client ?? getSupabase(), clubId);
      if (mine === doneRequest.current) setDone(found);
    } catch (e) {
      // Without the ticks every line shows: more to look at, never something hidden.
      console.warn("What’s been ticked off couldn’t be read:", e instanceof Error ? e.message : e);
    }
  }, [client, clubId]);

  const loadProgress = useCallback(() => {
    if (!clubId) return;
    const progressMine = ++progressRequest.current;
    setRosterError(null);
    (async () => {
      try {
        const loaded = await loadNeedsProgress(client ?? getSupabase(), clubId, now ?? new Date());
        if (progressMine === progressRequest.current) setRoster(loaded);
      } catch (e) {
        if (progressMine === progressRequest.current) {
          setRoster(null);
          setRosterError(e instanceof Error ? e.message : "");
        }
      }
    })();
  }, [client, clubId, now]);

  const loadWeek = useCallback(() => {
    if (!clubId) return;
    void loadDone();
    const mine = ++request.current;
    setError(null);
    inFlight.current = true;
    (async () => {
      try {
        const loaded = await loadNeedsWeek(client ?? getSupabase(), clubId, now ?? new Date(), shown === null ? null : parseDay(shown));
        if (mine !== request.current) return;
        inFlight.current = false;
        loadedAt.current = Date.now();
        setData(loaded);
      } catch (e) {
        if (mine === request.current) inFlight.current = false;
        if (mine === request.current) setData(null);
        if (mine === request.current) setError(e instanceof Error ? e.message : "");
      }
    })();
  }, [client, clubId, now, shown, loadDone]);

  const load = useCallback(() => {
    loadProgress();
    loadWeek();
  }, [loadProgress, loadWeek]);

  useEffect(() => {
    setRoster(null);
    setHeld(null);
    loadProgress();
    return () => {
      progressRequest.current += 1;
    };
  }, [loadProgress]);

  // Another week's lines are never shown as this one's: the old ones go before the new ones come.
  useEffect(() => {
    setData(null);
    loadedAt.current = null;
    inFlight.current = false;
    loadWeek();
    return () => {
      request.current += 1;
      doneRequest.current += 1;
    };
  }, [loadWeek]);

  // The club's own jobs (decision 137): fees, race entries, damage and safety on the week's outings. Read again with each
  // load of the week; until they answer (or where they can't) the week's own lines show without them.
  const [clubLines, setClubLines] = useState<NeedLine[]>([]);
  const clubRequest = useRef(0);
  useEffect(() => {
    const mine = ++clubRequest.current;
    if (!clubId || !data) {
      setClubLines([]);
      return;
    }
    (async () => {
      try {
        const found = await loadClubNeeds(client ?? getSupabase(), clubId, data, now ?? new Date());
        if (mine === clubRequest.current) setClubLines(found);
      } catch (e) {
        console.warn("Needs doing’s club jobs couldn’t be read:", e instanceof Error ? e.message : e);
      }
    })();
  }, [client, clubId, data, now]);

  const showWeek = useCallback((day: Date | null) => setShown(day === null ? null : dayText(day)), []);

  const tick = useCallback(async (lines: readonly NeedLine[], on: boolean) => {
    if (!clubId) return;
    try {
      await setFollowUpsDone(client ?? getSupabase(), clubId, lines, on);
      setDone((current) => {
        const next = new Map(current);
        for (const l of lines) {
          if (on) next.set(l.key, { facts: l.stamp, doneBy: null });
          else next.delete(l.key);
        }
        return next;
      });
    } finally {
      // Read back either way: part of a group may have been ticked before one failed.
      await loadDone();
    }
  }, [client, clubId, loadDone]);

  /** Moves "today" on when the local day has changed (a tab left open past midnight). True if it did. */
  const syncDay = useCallback((): boolean => {
    const day = startOfDay(now ?? new Date());
    if (day.getTime() === todayRef.current.getTime()) return false;
    todayRef.current = day;
    // Yesterday's roster and predictions are for other days: drop them, so progress reads "Working out…" until the new load.
    setRoster(null);
    setHeld(null);
    setToday(day);
    return true;
  }, [now]);

  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible" && syncDay()) load();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [syncDay, load]);

  const refresh = useCallback((force = false) => {
    if (syncDay()) {
      load();
      return;
    }
    if (!force && (inFlight.current || (loadedAt.current !== null && Date.now() - loadedAt.current < NEEDS.staleMs))) loadWeek();
    else load();
  }, [load, loadWeek, syncDay]);

  // Predictions at four weeks ago and today. The days are the same every render of a day (usePredictions keys by day).
  const days = useMemo(() => progressDays(today), [today]);
  const { predictions, error: predictionError, settledFor } = usePredictions(roster, days, runner);
  const settled = roster !== null && settledFor === roster;
  // The last answer that was complete is held while a refresh works, so the lines don't vanish and come back every 30 s.
  const [held, setHeld] = useState<{ roster: RosterData; predictions: typeof predictions; predictionError: string | null } | null>(null);
  useEffect(() => {
    if (settled && roster !== null) setHeld({ roster, predictions, predictionError });
  }, [settled, roster, predictions, predictionError]);
  const progress = useMemo<NeedsYou["progress"]>(() => {
    if (rosterError !== null) {
      return { status: "failed", note: `Couldn’t work out the 2k trends or who has no erg posts. ${rosterError}`.trim() };
    }
    if (!data || held === null) return { status: "loading", note: null };
    const scores = held.roster.declaredBestsFailed ? "Test scores couldn’t be read, so No erg posts is hidden." : null;
    if (held.predictionError !== null) {
      const note = `Predictions couldn’t be worked out, so the 2k trends aren’t shown. ${held.predictionError}`.trim();
      return { status: "noPredictions", note: scores ? `${note} ${scores}` : note };
    }
    return { status: "ready", note: scores };
  }, [data, held, rosterError]);

  const lines = useMemo(() => {
    if (!data) return null;
    const moment = now ?? new Date();
    // Progress lines wait for the predictions; if the run failed, the line that needs none is still made.
    const input = held !== null && (progress.status === "ready" || progress.status === "noPredictions")
      ? progressLines({ roster: held.roster, members: data.members, predictions: progress.status === "ready" ? held.predictions : null }, today) : [];
    return [...registerLines(data, moment), ...boatLines(data, today), ...clubLines, ...answerLines(data, moment), ...attendanceLines(data, today), ...input];
  }, [data, held, progress.status, today, now, clubLines]);

  const totalsFor = useCallback((rowerIds: ReadonlySet<string> | null): SquadTotals | null => {
    if (!data) return null;
    const members = rowerIds === null ? data.members : data.members.filter((m) => rowerIds.has(m.id));
    const ids = new Set(members.map((m) => m.id));
    const known = rosterError === null ? held : null;
    return {
      rowers: members.length,
      attendance: squadAttendance(data, ids, today),
      ergMetres: known && squadErgMetres(known.roster, ids, today),
      trend: known && progress.status === "ready"
        ? fasterTally({ roster: { ...known.roster, profiles: known.roster.profiles.filter((p) => ids.has(p.id)) }, members, predictions: known.predictions }, today) : null,
    };
  }, [data, held, rosterError, progress.status, today]);

  const value = useMemo<NeedsYou>(
    () => ({ data, error, today, progress, lines, team, done, tick, totalsFor, showWeek, refresh }),
    [data, error, today, progress, lines, team, done, tick, totalsFor, showWeek, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
