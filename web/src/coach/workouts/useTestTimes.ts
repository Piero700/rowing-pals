// Counts as their 2k (decision 130): on a standard test day, which typed results become the rowers' test times. Switches are
// on until turned off and aren't kept; nothing is saved until Save test times, which lists every change first.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import type { Notepad } from "../notepad/useNotepad";
import { announce } from "../shared/announce";
import { changeText, resultText, sameResult, savedFrom, testCell, testChange, type Standing, type TestCell, type TestResult } from "./testTimes";
import { loadStandings, recordTestTimes } from "./testTimesService";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export interface PendingTime {
  userId: string;
  name: string;
  result: TestResult;
  text: string;
  change: string;
}

export interface RowerTest {
  cell: TestCell;
  /** What this session has already saved for them, as text. */
  saved: string | null;
  /** The typed result is the one saved. */
  isSaved: boolean;
  counts: boolean;
}

export function useTestTimes(np: Notepad, today: string, client?: SupabaseClient) {
  const { test, testRep, workout } = np;
  // The day has to have come: a time can't be from a test that hasn't happened.
  const active = test !== null && testRep !== null && workout !== null && workout.workoutDate <= today;
  const ids = np.rowers.map((r) => r.id).sort().join(",");
  const [standings, setStandings] = useState<{ ids: string; by: Map<string, Standing> } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [off, setOff] = useState<ReadonlySet<string>>(() => new Set());
  const [pending, setPending] = useState<PendingTime[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const latest = useRef(np);
  latest.current = np;
  const key = test?.key ?? null;

  const read = useCallback(async () => {
    const by = await loadStandings(client ?? getSupabase(), ids === "" ? [] : ids.split(","), key ?? "");
    return { ids, by };
  }, [client, ids, key]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    setLoadError(null);
    read().then((s) => current && setStandings(s), (e) => current && setLoadError(message(e)));
    return () => {
      current = false;
    };
  }, [active, read, tries]);

  const fresh = standings !== null && standings.ids === ids ? standings.by : null;

  /** A rower's line, against `by` (what they had when it was last read). */
  function rowerTest(n: Notepad, rowerId: string, by: Map<string, Standing> | null): RowerTest {
    if (!n.test || n.testRep === null || !n.workout) return { cell: { kind: "none" }, saved: null, isSaved: false, counts: false };
    const spot = { rowerId, rep: n.testRep };
    const cell = testCell(n.test, n.cellAt(spot), n.scoreAt(spot));
    const saved = savedFrom(by?.get(rowerId), n.workout.id);
    const isSaved = saved !== null && cell.kind === "ready" && sameResult(saved, cell.result);
    return { cell, saved: saved && resultText(n.test, saved), isSaved, counts: cell.kind === "ready" && !isSaved && !off.has(rowerId) };
  }
  const of = (rowerId: string) => rowerTest(np, rowerId, fresh);

  const open = np.rowers.filter((r) => {
    const t = of(r.id);
    return t.cell.kind === "ready" && !t.isSaved;
  });
  const toSave = open.filter((r) => !off.has(r.id)).length;

  const setCounts = (rowerIds: readonly string[], on: boolean) => setOff((o) => {
    const n = new Set(o);
    for (const id of rowerIds) {
      if (on) n.delete(id);
      else n.add(id);
    }
    return n;
  });

  /** Waits for every typed score to be in, reads what each rower has now, and lists the changes. */
  async function review() {
    const typing = (n: Notepad) => `Finish the score you’re typing first: press ${n.nextTitle.startsWith("Next") ? "Next" : n.nextTitle}.`;
    if (np.hasTyped) {
      setError(typing(np));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const now = await read();
      setStandings(now);
      // After the read, not before it: a score put in meanwhile has to be in as well.
      const failed = await np.saveBeforeLeaving();
      if (failed !== null) throw new Error(failed);
      const n = latest.current;
      if (n.hasTyped) {
        setError(typing(n));
        return;
      }
      setPending(n.rowers.flatMap((r): PendingTime[] => {
        const t = rowerTest(n, r.id, now.by);
        if (!t.counts || t.cell.kind !== "ready" || !n.test || !n.workout) return [];
        const change = testChange(n.test, t.cell.result, n.workout.workoutDate, n.workout.id, now.by.get(r.id) ?? { entered: [], photos: [] });
        return [{ userId: r.id, name: r.name, result: t.cell.result, text: resultText(n.test, t.cell.result), change: changeText(n.test, t.cell.result, change) }];
      }));
    } catch (e) {
      setError(`Couldn’t get the test times ready. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!pending || !workout || pending.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await recordTestTimes(client ?? getSupabase(), workout.id, pending);
      announce(pending.length === 1 ? "1 test time saved." : `${pending.length} test times saved.`);
      setPending(null);
    } catch (e) {
      setError(`Couldn’t save the test times. None were saved. ${message(e)}`.trim());
      setBusy(false);
      return;
    }
    // They are saved whatever this read does; a failed one shows its own Try again.
    try {
      setStandings(await read());
    } catch (e) {
      setStandings(null);
      setLoadError(message(e));
    }
    setBusy(false);
  }

  return {
    active, test, noPiece: test !== null && testRep === null, ready: fresh !== null, loadError, retry: () => setTries((n) => n + 1), error, busy, of,
    open: open.map((r) => r.id), toSave, setCounts, review, pending, save,
    cancel: () => { setPending(null); setError(null); },
  };
}

export type TestTimes = ReturnType<typeof useTestTimes>;
