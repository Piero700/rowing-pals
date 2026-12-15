// The engine of an erg session's Results tab (NotepadViewModel, decisions 96, 130): every rower it is for, in erg order, one
// box per rep, filled from their own posts and whatever the club's coaches typed (or scanned on the iPhone), and the text
// boxes and tables a coach added. Scores save one at a time, as soon as Next or Sat out is pressed; the page (blocks, erg
// order) saves a moment after typing stops, and again on leaving. The page's Notes are the session's Notes tab: they are
// carried through a save as they are.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { coachesNotRowing, loadMembers, loadSquads } from "../calendar/calendarService";
import type { CoachWorkout, WorkoutPiece } from "../rules/calendarTypes";
import * as rules from "../rules/notepadRules";
import type { Cell, EntryMode, NotepadBlock, NotepadScore, Spot, StandardTest } from "../rules/notepadRules";
import { rowOf, type NotebookPage } from "../rules/notebookRules";
import { audienceText, rowedReps, splitTenthsText, type RowedRep } from "../rules/workoutRules";
import { testRep as testRepOf } from "../workouts/testTimes";
import { linkedSessions, loadWorkout, rowingAudience, workoutAudiences } from "../workouts/workoutService";
import {
  deleteScore, loadNotepad, loadPostedSplits, loadScores, savePage as savePageRpc, saveScore,
} from "./notepadService";

/** How long after the last edit the page saves (NotepadViewModel.pageChanged). */
export const PAGE_SAVE_DELAY_MS = 800;

export interface NotepadRower {
  id: string;
  name: string;
  shortName: string;
}

/** One rower's line on a test page (NotepadViewModel.TestLine). */
export interface TestLine {
  /** The piece's time, or the metres for a timed test. */
  result: string;
  split: string;
  rate: string;
  isPosted: boolean;
  splits: number[];
  source: "none" | "post" | "scanned" | "typed";
}

interface Loaded {
  id: string;
  workout: CoachWorkout;
  audienceText: string;
  squads: Record<string, string>;
  test: StandardTest | null;
  reps: (WorkoutPiece | null)[];
  /** The rowers the workout is for, by id. */
  people: Map<string, NotepadRower>;
  posted: Map<string, (RowedRep | null)[]>;
  postedSplits: Map<string, number[]>;
}

interface Page {
  blocks: NotepadBlock[];
  order: string[];
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The page as the server keeps it: every box cut to its limit. */
function clippedPage(page: Page): Page {
  return {
    blocks: page.blocks.map((b) => ({
      ...b,
      text: rules.clipped(b.text, rules.maxTextLength),
      title: rules.clipped(b.title, rules.maxTitleLength),
      cells: b.cells.map((row) => row.map((c) => rules.clipped(c, rules.maxTableCellLength))),
    })),
    order: page.order,
  };
}
const pageText = (page: Page) => JSON.stringify(clippedPage(page));

export function useNotepad(workoutId: string, clubId: string, client?: SupabaseClient) {
  const db = useCallback(() => client ?? getSupabase(), [client]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [noted, setNoted] = useState<Map<string, NotepadScore>>(() => new Map());
  const [blocks, setBlocks] = useState<NotepadBlock[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  // The box being typed into, and what's typed so far.
  const [selection, setSelection] = useState<Spot | null>(null);
  const [mode, setMode] = useState<EntryMode>("split");
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [metresText, setMetresText] = useState("");
  const [rateText, setRateText] = useState("");

  // What the server last held, so loading or a no-op edit never saves.
  const saved = useRef(pageText({ blocks: [], order: [] }));
  const [savedText, setSavedText] = useState(saved.current);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Page>({ blocks: [], order: [] });
  latest.current = { blocks, order };
  // Score saves and deletes still on their way, by box: leaving waits for them, and a reload keeps what they show.
  const inFlight = useRef(new Set<Promise<string | null>>());
  const inFlightKeys = useRef(new Map<string, number>());
  // When each box's last save settled, against when a load began: an answer read before that save is older than the box.
  const clock = useRef(0);
  const settled = useRef(new Map<string, number>());
  // The page text a save is sending right now, if any.
  const sending = useRef<string | null>(null);

  // Only the latest load applies: an answer for another workout, or an earlier try, is dropped.
  useEffect(() => {
    let current = true;
    setLoadError(null);
    const began = ++clock.current;
    (async () => {
      try {
        const c = db();
        const workout = await loadWorkout(c, workoutId);
        const [audiences, sessions, members, squads, page, scores, coaches, splits] = await Promise.all([
          workoutAudiences(c, [workoutId]), linkedSessions(c, [workoutId]), loadMembers(c, clubId), loadSquads(c, clubId),
          loadNotepad(c, workoutId), loadScores(c, workoutId), coachesNotRowing(c, clubId),
          // Posted 500m splits are extra: if they can't be read, the page still opens.
          loadPostedSplits(c, workoutId).catch(() => new Map<string, number[]>()),
        ]);
        if (!current) return;
        const audience = rowingAudience(workout, audiences.get(workoutId) ?? new Set(), coaches, [...sessions, ...scores].map((x) => x.userId));
        const inWorkout = members.filter((m) => audience.has(m.id));
        const pieces = rules.piecesOfWorkout(workout);
        const posted = new Map<string, (RowedRep | null)[]>();
        for (const m of inWorkout) {
          const segments = sessions.filter((s) => s.userId === m.id).flatMap((s) => s.segments);
          if (segments.length > 0) posted.set(m.id, rowedReps(pieces, segments));
        }
        const people = new Map(inWorkout.map((m) => [m.id, { id: m.id, name: m.displayName, shortName: rules.shortName(m.displayName) }]));
        const squadNames = Object.fromEntries(squads.map((s) => [s.id, s.name]));
        setLoaded({
          id: workoutId, workout, test: rules.testOf(workout), reps: rules.reps(pieces), people, posted, postedSplits: splits, squads: squadNames,
          audienceText: audienceText(workout, squadNames, Object.fromEntries(members.map((m) => [m.id, m.displayName]))),
        });
        // A box saved since this load began, or whose save is still on its way, keeps what it shows: a score just put in
        // never vanishes.
        const newer = new Set([...inFlightKeys.current.keys(), ...[...settled.current].filter(([, at]) => at > began).map(([key]) => key)]);
        const server = new Map(scores.map((s) => [rules.spotKey({ rowerId: s.userId, rep: s.pieceIndex }), s]));
        setNoted((shown) => {
          for (const key of newer) {
            const mine = shown.get(key);
            if (mine) server.set(key, mine);
            else server.delete(key);
          }
          return server;
        });
        const freshOrder = rules.ordered(inWorkout.map((m) => ({ id: m.id, name: m.displayName })), page?.rowerOrder ?? []);
        // Only replace what's on screen with the server's page when nothing is waiting to save.
        if (timer.current === null && pageText(latest.current) === saved.current) {
          const fresh = { blocks: page?.blocks ?? [], order: freshOrder };
          setBlocks(fresh.blocks);
          setOrder(fresh.order);
          saved.current = pageText(fresh);
          setSavedText(saved.current);
        }
      } catch (e) {
        if (current) setLoadError(`Couldn’t load the results. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [workoutId, clubId, db, tries]);

  // Back on the tab (the iPhone reloads on coming back to the page): show scores another coach put in meanwhile.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") setTries((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const fresh = loaded !== null && loaded.id === workoutId ? loaded : null;
  const reps = fresh?.reps ?? [null];
  const rowers = useMemo(
    () => (fresh ? order.map((id) => fresh.people.get(id)).filter((r): r is NotepadRower => r !== undefined) : []),
    [fresh, order],
  );

  // MARK: - Saving the page

  /** Saves the page now if it changed. Null when it's saved; otherwise the database's message, which is also shown. */
  const savePageNow = useCallback(async (): Promise<string | null> => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const page = clippedPage(latest.current);
    const text = pageText(page);
    if (text === saved.current) return null;
    sending.current = text;
    try {
      // The page saves whole, so the session's note, written on its Notes tab, is read again first and kept.
      const notes = (await loadNotepad(db(), workoutId))?.notes ?? "";
      await savePageRpc(db(), workoutId, page.blocks, notes, page.order);
      saved.current = text;
      setSavedText(text);
      setError(null);
      return null;
    } catch (e) {
      setError(message(e));
      return message(e);
    } finally {
      if (sending.current === text) sending.current = null;
    }
  }, [db, workoutId]);

  const pageDirty = pageText({ blocks, order }) !== savedText;
  useEffect(() => {
    if (!pageDirty) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void savePageNow();
    }, PAGE_SAVE_DELAY_MS);
  }, [blocks, order, pageDirty, savePageNow]);
  // The page going away some other way than moving to another page (signing out, say), which useNotepadLeave can't hold
  // up: whatever is waiting is sent once, straight to the database, and nothing is set on the page that's gone. An error
  // can't be shown any more, so it's dropped. A save already on its way with the same page isn't sent twice.
  const unmountSave = useRef({ db, workoutId });
  unmountSave.current = { db, workoutId };
  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const page = clippedPage(latest.current);
    const text = pageText(page);
    if (text === saved.current || text === sending.current) return;
    const { db: client, workoutId: id } = unmountSave.current;
    loadNotepad(client(), id).then((now) => savePageRpc(client(), id, page.blocks, now?.notes ?? "", page.order)).catch(() => {});
  }, []);

  /** True while anything on the page isn't on the server yet: page edits waiting or saving, or a score on its way. */
  const isSaving = useCallback(
    () => timer.current !== null || pageText(latest.current) !== saved.current || inFlight.current.size > 0,
    [],
  );

  /** Leaving the page (NotepadView's onDisappear): saves the page now and waits for every score still on its way.
   *  Null when all of it is saved; otherwise the first database message, so the coach can choose to stay. */
  const saveBeforeLeaving = useCallback(async (): Promise<string | null> => {
    const scores = [...inFlight.current];
    const results = await Promise.all([savePageNow(), ...scores]);
    return results.find((r) => r !== null) ?? null;
  }, [savePageNow]);

  /** Runs a score save or delete, counted as on its way until it settles. */
  const track = useCallback((key: string, work: Promise<string | null>): Promise<string | null> => {
    inFlightKeys.current.set(key, (inFlightKeys.current.get(key) ?? 0) + 1);
    const done = work.finally(() => {
      inFlight.current.delete(done);
      settled.current.set(key, ++clock.current);
      const left = (inFlightKeys.current.get(key) ?? 1) - 1;
      if (left > 0) inFlightKeys.current.set(key, left);
      else inFlightKeys.current.delete(key);
    });
    inFlight.current.add(done);
    return done;
  }, []);

  // MARK: - Boxes

  const postedRep = useCallback((spot: Spot): RowedRep | null => fresh?.posted.get(spot.rowerId)?.[spot.rep] ?? null, [fresh]);
  const scoreAt = useCallback((spot: Spot): NotepadScore | null => noted.get(rules.spotKey(spot)) ?? null, [noted]);
  const cellAt = useCallback(
    (spot: Spot): Cell => rules.cell(noted.get(rules.spotKey(spot)), postedRep(spot)?.splitMs ?? null),
    [noted, postedRep],
  );
  const splitAt = useCallback((spot: Spot): number | null => {
    const c = cellAt(spot);
    return c.kind === "posted" || c.kind === "noted" ? c.splitMs : null;
  }, [cellAt]);

  /** The metres a timed piece's box shows; null for a distance piece or an empty box. */
  const metresAtSpot = useCallback((spot: Spot): number | null => {
    const piece = reps[spot.rep] ?? null;
    if (!piece || piece.kind !== "time") return null;
    const c = cellAt(spot);
    if (c.kind !== "posted" && c.kind !== "noted") return null;
    return (c.kind === "noted" ? scoreAt(spot)?.distanceM : null) ?? rules.metresAt(c.splitMs, piece);
  }, [reps, scoreAt, cellAt]);

  /** The whole page as the averages are worked out from it (`notebookRules`), with each rower's targets. */
  const pageWith = useCallback((target: (rowerId: string, piece: WorkoutPiece) => number | null): NotebookPage | null => fresh && {
    workout: fresh.workout, reps: fresh.reps, test: fresh.test, notes: "",
    rows: rowers.map((rower) => rowOf({
      rower, reps: fresh.reps, test: fresh.test, noted: (rep) => scoreAt({ rowerId: rower.id, rep }),
      posted: fresh.posted.get(rower.id) ?? null, target: (piece) => target(rower.id, piece),
    })),
  }, [fresh, rowers, scoreAt]);

  const testLine = useCallback((rowerId: string): TestLine => {
    const spot = { rowerId, rep: 0 };
    const piece = reps[0] ?? null;
    const split = splitAt(spot);
    if (split === null) return { result: "–", split: "", rate: "", isPosted: false, splits: [], source: "none" };
    const score = cellAt(spot).kind === "noted" ? scoreAt(spot) : null;
    const postedRate = score ? null : postedRep(spot)?.rate ?? null;
    const rate = score ? score.rate : postedRate === null ? null : Math.round(postedRate);
    let result: string;
    if (piece?.kind === "time") {
      const m = metresAtSpot(spot);
      result = m === null ? "–" : rules.grouped(m);
    } else {
      const time = score?.timeMs ?? rules.timeAt(split, piece);
      result = splitTenthsText(time ?? split);
    }
    return {
      result, split: splitTenthsText(split), rate: rate === null ? "" : String(rate), isPosted: score === null,
      splits: score ? (score.splits500Ms ?? []) : (fresh?.postedSplits.get(rowerId) ?? []),
      source: score ? (score.source === "scanned" ? "scanned" : "typed") : "post",
    };
  }, [reps, splitAt, cellAt, scoreAt, postedRep, metresAtSpot, fresh]);

  // MARK: - Typing

  const selectedPiece = selection ? (reps[selection.rep] ?? null) : null;
  const entryModes = rules.modes(selectedPiece);
  /** The chosen box is filled by the rower's own post, so there is nothing to type. */
  const isPosted = selection !== null && cellAt(selection).kind === "posted";
  const hasTyped = !isPosted && (mode === "metres" ? metresText !== "" : durationMs !== null);
  const typedEntry = useMemo(() => {
    if (mode === "metres") {
      const m = rules.metres(metresText);
      return m === null ? null : rules.entry(m, "metres", selectedPiece);
    }
    return durationMs === null ? null : rules.entry(durationMs, mode, selectedPiece);
  }, [mode, metresText, durationMs, selectedPiece]);

  const clearTyping = () => {
    setDurationMs(null);
    setMetresText("");
    setRateText("");
  };

  /** The page as Next will see it once what's typed is saved. */
  const cellAfterSaving = useCallback((spot: Spot): Cell => {
    if (selection && spot.rowerId === selection.rowerId && spot.rep === selection.rep && typedEntry) return { kind: "noted", splitMs: typedEntry.splitMs };
    return cellAt(spot);
  }, [selection, typedEntry, cellAt]);

  const nextSpot = selection ? rules.next(selection, rowers.map((r) => r.id), reps.length, cellAfterSaving) : null;
  const isTestPage = fresh?.test != null && reps.length === 1;

  const testRep = fresh ? testRepOf(fresh.test, reps) : null;

  /** A test is typed as its time or metres, which is what a test time needs; anything else keeps what was typed last. */
  function pickMode(spot: Spot) {
    const available = rules.modes(reps[spot.rep] ?? null);
    const isTest = isTestPage || spot.rep === testRep;
    if (isTest && spot.rep !== selection?.rep) setMode(available.includes("metres") ? "metres" : available.includes("time") ? "time" : "split");
    else if (!available.includes(mode)) setMode("split");
  }

  function select(spot: Spot) {
    setSelection(spot);
    clearTyping();
    pickMode(spot);
  }

  function moveTo(spot: Spot | null) {
    clearTyping();
    setSelection(spot);
    if (spot) pickMode(spot);
  }

  function closeEntry() {
    setSelection(null);
    clearTyping();
  }

  /** Shows the score at once and saves it; puts the old one back if the save fails. */
  function save(score: NotepadScore): Promise<string | null> {
    const key = rules.spotKey({ rowerId: score.userId, rep: score.pieceIndex });
    const previous = noted.get(key);
    setNoted((m) => new Map(m).set(key, score));
    return track(key, (async () => {
      try {
        await saveScore(db(), score);
        setError(null);
        return null;
      } catch (e) {
        setNoted((m) => {
          const back = new Map(m);
          if (previous) back.set(key, previous);
          else back.delete(key);
          return back;
        });
        setError(message(e));
        return message(e);
      }
    })());
  }

  /** Saves what's typed (if anything) and moves on. */
  async function next() {
    if (!selection) return;
    const target = nextSpot;
    if (hasTyped) {
      if (!typedEntry) {
        setError("Type a split between 0:30.0 and 10:00.0.");
        return;
      }
      const score: NotepadScore = {
        workoutId, userId: selection.rowerId, pieceIndex: selection.rep, splitMs: typedEntry.splitMs, timeMs: typedEntry.timeMs,
        distanceM: typedEntry.distanceM, rate: rules.rate(rateText), satOut: false, source: "typed", splits500Ms: null,
      };
      moveTo(target);
      await save(score);
      return;
    }
    moveTo(target);
  }

  async function markSatOut() {
    if (!selection) return;
    const score: NotepadScore = {
      workoutId, userId: selection.rowerId, pieceIndex: selection.rep, splitMs: null, timeMs: null, distanceM: null, rate: null,
      satOut: true, source: "typed", splits500Ms: null,
    };
    const target = rules.next(selection, rowers.map((r) => r.id), reps.length, cellAt);
    moveTo(target);
    await save(score);
  }

  /** Takes the coach's score off the selected box. */
  async function clearScore() {
    if (!selection) return;
    const key = rules.spotKey(selection);
    const previous = noted.get(key);
    if (!previous) return;
    setNoted((m) => {
      const without = new Map(m);
      without.delete(key);
      return without;
    });
    clearTyping();
    const { rowerId, rep } = selection;
    await track(key, (async () => {
      try {
        await deleteScore(db(), workoutId, rowerId, rep);
        setError(null);
        return null;
      } catch (e) {
        setNoted((m) => new Map(m).set(key, previous));
        setError(message(e));
        return message(e);
      }
    })());
  }

  // MARK: - Words for the entry bar

  const selectedRower = selection ? rowers.find((r) => r.id === selection.rowerId) ?? null : null;
  const selectionTitle = selection && selectedRower
    ? (reps.length > 1 ? `${selectedRower.name} · piece ${selection.rep + 1}` : selectedRower.name) : "";
  const selectionNote = (() => {
    if (!selection) return "";
    const c = cellAt(selection);
    if (c.kind === "empty") return "Type it off the monitor.";
    if (c.kind === "posted") {
      const typed = scoreAt(selection);
      const also = !typed ? "" : typed.satOut ? " You also marked them as sat out, which isn’t used." : ` You also typed ${splitTenthsText(typed.splitMs ?? 0)}, which isn’t used.`;
      return `From their own post: ${splitTenthsText(c.splitMs)}. A post is used over a typed number.${also}`;
    }
    if (c.kind === "noted") {
      const typed = scoreAt(selection);
      const result = typed?.timeMs != null ? splitTenthsText(typed.timeMs) : typed?.distanceM != null ? `${rules.grouped(typed.distanceM)} m` : null;
      const by = typed?.source === "scanned" ? "Scanned" : "Typed";
      return `${by}: ${result === null ? "" : `${result}, `}${splitTenthsText(c.splitMs)} /500m. Type to change it.`;
    }
    return "Marked as sat out. Type a score to change it.";
  })();
  const nextTitle = (() => {
    if (!selection || !nextSpot) return "Done";
    if (nextSpot.rep !== selection.rep) return `Next · piece ${nextSpot.rep + 1}`;
    return `Next · ${rowers.find((r) => r.id === nextSpot.rowerId)?.shortName ?? ""}`;
  })();
  const typedHint = (() => {
    if (!hasTyped) return mode === "split" ? "Average split /500m" : mode === "time" ? "Time for the piece" : "Metres rowed";
    if (!typedEntry) return "That isn’t a split a rower could hold.";
    return mode === "split" ? "Split /500m" : `= ${splitTenthsText(typedEntry.splitMs)} /500m`;
  })();

  return {
    workout: fresh?.workout ?? null,
    audienceText: fresh?.audienceText ?? "",
    squads: fresh?.squads ?? {},
    test: fresh?.test ?? null,
    reps, rowers, isTestPage, testRep,
    loadError, retry: () => setTries((n) => n + 1),
    error,
    cellAt, scoreAt, metresAtSpot, testLine, pageWith,
    // Typing
    selection, select, closeEntry, mode, setMode: (m: EntryMode) => { setMode(m); setDurationMs(null); setMetresText(""); },
    modes: entryModes, durationMs, setDurationMs, metresText, setMetresText, rateText, setRateText,
    isPosted, hasTyped, typedEntry, typedHint, selectionTitle, selectionNote, nextTitle, nextSpot,
    canClear: selection ? noted.has(rules.spotKey(selection)) : false,
    next, markSatOut, clearScore,
    // Page
    blocks, setBlocks,
    moveRower: (from: number, to: number) => setOrder((o) => rules.moved(o, [from], to)),
    dirty: hasTyped || pageDirty,
    isSaving, saveBeforeLeaving,
  };
}

export type Notepad = ReturnType<typeof useNotepad>;
