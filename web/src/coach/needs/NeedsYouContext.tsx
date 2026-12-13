import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase } from "../../lib/supabase";
import { NEEDS } from "../tokens";
import { dismiss as storeDismiss, dismissedKeys, undo as storeUndo } from "./dismissals";
import { boatLines, weekLines, type NeedLine, type NeedsWeekData } from "./needsYouRules";
import { loadNeedsWeek } from "./needsYouService";

export interface NeedsYou {
  /** Null until the first load answers, and with no club. */
  data: NeedsWeekData | null;
  error: string | null;
  today: Date;
  /** Every line whose reason is true now, cleared or not. */
  lines: NeedLine[];
  /** The lines not cleared today: what is open (the side bar's count). Null until loaded. */
  open: NeedLine[] | null;
  /** Lines cleared today, oldest first. */
  done: NeedLine[];
  clear: (line: NeedLine) => void;
  /** Brings back the line cleared last. */
  undoLast: () => void;
  /** Loads again unless the data is fresh. `force` loads regardless (Try again). */
  refresh: (force?: boolean) => void;
}

const NONE: NeedsYou = {
  data: null, error: null, today: new Date(), lines: [], open: null, done: [], clear: () => {}, undoLast: () => {}, refresh: () => {},
};

const Ctx = createContext<NeedsYou>(NONE);
export const useNeedsYou = (): NeedsYou => useContext(Ctx);

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Loads Needs you's data once for the whole shell, so the side bar's count and the home page agree. Only the answer to
 * the latest request applies. Cleared lines are remembered per club and local day (`dismissals`). */
export function NeedsYouProvider({ clubId, client, now, children }: { clubId: string | null; client?: SupabaseClient; now?: Date; children: ReactNode }) {
  const [today, setToday] = useState(() => startOfDay(now ?? new Date()));
  const [data, setData] = useState<NeedsWeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The keys cleared today are kept here; localStorage (`dismissals`) is a best-effort copy so a reload remembers them.
  // With storage blocked or full, ✓ and Undo still work until the page closes.
  const [cleared, setCleared] = useState<string[]>(() => dismissedKeys(today));
  const todayRef = useRef(today);
  todayRef.current = today;
  const request = useRef(0);
  const loadedAt = useRef<number | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(() => {
    if (!clubId) return;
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
    loadedAt.current = null;
    inFlight.current = false;
    load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  /** Moves "today" on when the local day has changed (a tab left open past midnight). True if it did. */
  const syncDay = useCallback((): boolean => {
    const day = startOfDay(now ?? new Date());
    if (day.getTime() === todayRef.current.getTime()) return false;
    todayRef.current = day;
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

  const keyOf = useCallback((line: NeedLine) => `${clubId}:${line.key}`, [clubId]);
  const lines = useMemo(() => (data ? [...weekLines(data, today), ...boatLines(data, today)] : []), [data, today]);
  const value = useMemo<NeedsYou>(() => {
    const isDone = (l: NeedLine) => cleared.includes(keyOf(l));
    // A cleared key whose line is gone isn't counted; its line coming back tomorrow is handled by the day's reset.
    const done = cleared.map((k) => lines.find((l) => keyOf(l) === k)).filter((l): l is NeedLine => !!l);
    return {
      data, error, today, lines, open: data ? lines.filter((l) => !isDone(l)) : null, done,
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
    };
  }, [cleared, data, error, keyOf, lines, refresh, today]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
