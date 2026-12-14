import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase } from "../../lib/supabase";
import { NEEDS } from "../tokens";
import { dismiss as storeDismiss, dismissedKeys, undo as storeUndo } from "./dismissals";
import { defaultRunner, usePredictions, type PredictionRunner } from "../predictions/usePredictions";
import type { RosterData } from "../predictions/rosterData";
import {
  boatLines, fasterTally, progressDays, progressLines, weekLines, type NeedLine, type NeedsWeekData, type ProgressStatus, type ProgressTotal,
} from "./needsYouRules";
import { loadNeedsProgress, loadNeedsWeek } from "./needsYouService";
import { startOfDay } from "../rules/dates";

export interface NeedsYou {
  /** Null until the first load answers, and with no club. */
  data: NeedsWeekData | null;
  error: string | null;
  today: Date;
  /** How the progress lines (no faster, no erg posts) stand, and a note when they are held or partly missing. */
  progress: ProgressTotal & { note: string | null };
  /** Every line whose reason is true now, cleared or not. */
  lines: NeedLine[];
  /** The lines not cleared today: what is open (the side bar's count). Null until loaded. */
  open: NeedLine[] | null;
  /** Lines cleared today, oldest first. */
  done: NeedLine[];
  clear: (line: NeedLine) => void;
  /** The Getting faster tally for only these rowers (the new version's filtered totals). Null while predictions aren't there. */
  tallyFor: (rowerIds: ReadonlySet<string>) => { faster: number; counted: number } | null;
  /** Brings back the line cleared last. */
  undoLast: () => void;
  /** Loads again unless the data is fresh. `force` loads regardless (Try again). */
  refresh: (force?: boolean) => void;
}

const NONE: NeedsYou = {
  data: null, error: null, today: new Date(), progress: { status: "loading", tally: null, note: null }, lines: [], open: null, done: [], clear: () => {}, undoLast: () => {}, refresh: () => {}, tallyFor: () => null,
};

const Ctx = createContext<NeedsYou>(NONE);
export const useNeedsYou = (): NeedsYou => useContext(Ctx);


/** Loads Needs you's data once for the whole shell, so the side bar's count and the home page agree. Only the answer to
 * the latest request applies. Cleared lines are remembered per club and local day (`dismissals`). */
export function NeedsYouProvider(
  { clubId, client, now, runner = defaultRunner, children }:
  { clubId: string | null; client?: SupabaseClient; now?: Date; runner?: PredictionRunner; children: ReactNode },
) {
  const [today, setToday] = useState(() => startOfDay(now ?? new Date()));
  const [data, setData] = useState<NeedsWeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The keys cleared today are kept here; localStorage (`dismissals`) is a best-effort copy so a reload remembers them.
  // With storage blocked or full, ✓ and Undo still work until the page closes.
  const [cleared, setCleared] = useState<string[]>(() => dismissedKeys(today));
  // The progress lines' own read and prediction run: a failure of either never hides the week's lines.
  const [roster, setRoster] = useState<RosterData | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const progressRequest = useRef(0);
  const todayRef = useRef(today);
  todayRef.current = today;
  const request = useRef(0);
  const loadedAt = useRef<number | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(() => {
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
    const mine = ++request.current;
    setError(null);
    inFlight.current = true;
    (async () => {
      try {
        const loaded = await loadNeedsWeek(client ?? getSupabase(), clubId, now ?? new Date());
        if (mine !== request.current) return;
        inFlight.current = false;
        loadedAt.current = Date.now();
        setData(loaded);
      } catch (e) {
        if (mine === request.current) inFlight.current = false;
        if (mine === request.current) setData(null);
        if (mine === request.current) setError(`Couldn’t load Needs you. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
  }, [client, clubId, now]);

  useEffect(() => {
    setData(null);
    setRoster(null);
    setHeld(null);
    loadedAt.current = null;
    inFlight.current = false;
    load();
    return () => {
      request.current += 1;
      progressRequest.current += 1;
    };
  }, [load]);

  /** Moves "today" on when the local day has changed (a tab left open past midnight). True if it did. */
  const syncDay = useCallback((): boolean => {
    const day = startOfDay(now ?? new Date());
    if (day.getTime() === todayRef.current.getTime()) return false;
    todayRef.current = day;
    // Yesterday's roster and predictions are for other days: drop them, so progress reads "Working out…" until the new load.
    setRoster(null);
    setHeld(null);
    setToday(day);
    setCleared(dismissedKeys(day));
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
    if (!force && (inFlight.current || (loadedAt.current !== null && Date.now() - loadedAt.current < NEEDS.staleMs))) return;
    load();
  }, [load, syncDay]);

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
      return { status: "failed", tally: null, note: `Couldn’t work out who isn’t getting faster or has no erg posts. ${rosterError}`.trim() };
    }
    if (!data || held === null) return { status: "loading", tally: null, note: null };
    const scores = held.roster.declaredBestsFailed ? "Test scores couldn’t be read, so No erg posts is hidden." : null;
    if (held.predictionError !== null) {
      const note = `Predictions couldn’t be worked out, so who isn’t getting faster isn’t shown. ${held.predictionError}`.trim();
      return { status: "noPredictions", tally: null, note: scores ? `${note} ${scores}` : note };
    }
    const note = scores;
    return { status: "ready", tally: fasterTally({ roster: held.roster, members: data.members, predictions: held.predictions }, today), note };
  }, [data, held, rosterError, today]);

  const keyOf = useCallback((line: NeedLine) => `${clubId}:${line.key}`, [clubId]);
  const lines = useMemo(() => {
    if (!data) return [];
    // Progress lines wait for the predictions; if the run failed, the line that needs none is still made.
    const input = held !== null && (progress.status === "ready" || progress.status === "noPredictions")
      ? progressLines({ roster: held.roster, members: data.members, predictions: progress.status === "ready" ? held.predictions : null }, today) : [];
    return [...weekLines(data, today), ...input, ...boatLines(data, today)];
  }, [data, held, progress.status, today]);
  const value = useMemo<NeedsYou>(() => {
    const isDone = (l: NeedLine) => cleared.includes(keyOf(l));
    // A cleared key whose line is gone isn't counted; its line coming back tomorrow is handled by the day's reset.
    const done = cleared.map((k) => lines.find((l) => keyOf(l) === k)).filter((l): l is NeedLine => !!l);
    return {
      data, error, today, progress, lines, open: data ? lines.filter((l) => !isDone(l)) : null, done,
      clear: (line) => {
        storeDismiss(keyOf(line), today);
        setCleared((keys) => (keys.includes(keyOf(line)) ? keys : [...keys, keyOf(line)]));
      },
      undoLast: () => {
        const last = done[done.length - 1];
        if (!last) return;
        storeUndo(keyOf(last));
        setCleared((keys) => keys.filter((k) => k !== keyOf(last)));
      },
      refresh,
      tallyFor: (ids) => {
        if (!data || held === null || progress.status !== "ready") return null;
        return fasterTally({
          roster: { ...held.roster, profiles: held.roster.profiles.filter((p) => ids.has(p.id)) },
          members: data.members.filter((m) => ids.has(m.id)), predictions: held.predictions,
        }, today);
      },
    };
  }, [cleared, data, error, held, keyOf, lines, progress, refresh, today]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
