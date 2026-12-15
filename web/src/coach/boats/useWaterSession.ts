// The water session screen's behaviour (WaterSessionViewModel): load or prefill, the session saved as soon as it needs
// to exist (adding a boat, sending, Save, or leaving with a title), its boats, who can go, and sending.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { loadEvent, loadMembers, loadPractice } from "../calendar/calendarService";
import { parseDay } from "../rules/calendarRules";
import {
  addSavedBoat, availabilityOf, boatsOfSessions, deleteSessionBoat, deleteWaterSession, saveWaterSession, savedBoats as readSavedBoats,
  sendWaterSession, sessionById, sessionForEvent, sessionForPractice,
} from "./boatService";
import type { SavedBoatRecord, SessionBoat } from "./boatService";
import {
  NO_TITLE, detailsOf, formFromEvent, formFromPractice, formFromSession, hasTitle, newForm, toDraft,
} from "./waterSessionModel";
import type { SessionForm } from "./waterSessionModel";

/** Where a new session starts from: a day, a practice (Plan boats) or a race (Crew boats). */
export interface Seed {
  day: Date | null;
  practiceId: string | null;
  eventId: string | null;
}

export interface UseWaterSessionArgs {
  clubId: string;
  client?: SupabaseClient;
  /** Null for a new session. */
  sessionId: string | null;
  seed: Seed;
  /** Inside a session's or race's own page (decision 130): an outing that doesn't exist yet is made when a boat is added or
   * something is typed, never by only looking. */
  quiet?: boolean;
  /** The session was saved for the first time (the address moves to it). Not called once the screen has gone. */
  onCreated?: (id: string) => void;
  /** A new session from a practice or race that already has one: open that instead. */
  onExisting?: (id: string) => void;
  /** Anything changed that the Boats list shows. */
  onChanged?: () => void;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export function useWaterSession(args: UseWaterSessionArgs) {
  const { clubId, client, seed, quiet = false } = args;
  const db = useCallback(() => client ?? getSupabase(), [client]);
  const callbacks = useRef(args);
  callbacks.current = args;

  const [form, setFormState] = useState<SessionForm>(() => newForm(seed.day ?? new Date()));
  const formRef = useRef(form);
  const [sessionId, setSessionId] = useState<string | null>(args.sessionId);
  const idRef = useRef<string | null>(args.sessionId);
  const [practiceId, setPracticeId] = useState<string | null>(seed.practiceId);
  const [eventId, setEventId] = useState<string | null>(seed.eventId);
  const linkRef = useRef({ practiceId: seed.practiceId, eventId: seed.eventId });
  const [boats, setBoats] = useState<SessionBoat[]>([]);
  const [saved, setSaved] = useState<SavedBoatRecord[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [available, setAvailable] = useState<Set<string> | null>(null);
  const [cant, setCant] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savedDetails, setSavedDetails] = useState<string | null>(null);
  const savedRef = useRef<string | null>(null);
  const mounted = useRef(true);
  const deleted = useRef(false);
  const inFlight = useRef<Promise<unknown> | null>(null);
  const failure = useRef<string | null>(null);
  const ownNavigation = useRef(false);
  const [tries, setTries] = useState(0);
  const loadedRef = useRef(false);
  loadedRef.current = loaded;

  /** Whether this form has something to save. */
  const unsaved = useCallback((f: SessionForm, id: string | null, details: string | null): boolean =>
    (id === null && !quiet ? hasTitle(f) : id === null ? hasTitle(f) && details !== null && details !== detailsOf(f) : details !== detailsOf(f)), [quiet]);

  const setForm = useCallback((next: SessionForm) => {
    formRef.current = next;
    setFormState(next);
  }, []);
  const markSaved = useCallback((details: string | null) => {
    savedRef.current = details;
    setSavedDetails(details);
  }, []);

  const applyAvailability = useCallback(async (link: { practiceId: string | null; eventId: string | null }, strict: boolean, isCurrent: () => boolean = () => true) => {
    try {
      const result = await availabilityOf(db(), link);
      if (!isCurrent()) return;
      setAvailable(result ? result.available : null);
      setCant(result ? new Set(result.cant.keys()) : new Set());
    } catch (e) {
      if (strict) throw e;
      if (!isCurrent()) return;
      setAvailable(null);
      setCant(new Set());
    }
  }, [db]);

  // Load. Only the load for this session applies: a slower answer after the screen has moved on is dropped.
  useEffect(() => {
    // The address moving to the session this screen just made is not a new screen: keep what is on it.
    if (args.sessionId !== null && args.sessionId === idRef.current && loadedRef.current) return;
    let current = true;
    setLoaded(false);
    setLoadError(null);
    (async () => {
      try {
        const supabase = db();
        const [members, savedBoats] = await Promise.all([loadMembers(supabase, clubId), readSavedBoats(supabase, clubId)]);
        let nextForm: SessionForm | null = null;
        let existing = false;
        if (args.sessionId) {
          const session = await sessionById(supabase, args.sessionId);
          const boatList = await boatsOfSessions(supabase, [session.id]);
          if (!current) return;
          setBoats(boatList);
          nextForm = formFromSession(session);
          linkRef.current = { practiceId: session.practiceId, eventId: session.eventId };
          setPracticeId(session.practiceId);
          setEventId(session.eventId);
          await applyAvailability(linkRef.current, false, () => current);
          existing = true;
        } else if (seed.practiceId) {
          // "Plan boats" opens the session already planned from this practice rather than making a second.
          const already = await sessionForPractice(supabase, seed.practiceId);
          if (already) {
            if (current) callbacks.current.onExisting?.(already.id);
            return;
          }
          nextForm = formFromPractice(await loadPractice(supabase, seed.practiceId));
          // There is no title to type on the session's own page.
          if (quiet && !hasTitle(nextForm)) nextForm = { ...nextForm, title: "Outing" };
          await applyAvailability({ practiceId: seed.practiceId, eventId: null }, true, () => current);
        } else if (seed.eventId) {
          const already = await sessionForEvent(supabase, seed.eventId);
          if (already) {
            if (current) callbacks.current.onExisting?.(already.id);
            return;
          }
          const event = await loadEvent(supabase, seed.eventId);
          nextForm = formFromEvent(event, parseDay(event.firstDay) ?? new Date());
          await applyAvailability({ practiceId: null, eventId: seed.eventId }, true, () => current);
        }
        if (!current) return;
        // The page round it can move this screen to another outing (one already there, or none after a delete) without a new one.
        idRef.current = args.sessionId;
        setSessionId(args.sessionId);
        if (!existing) setBoats([]);
        setNames(new Map(members.map((m) => [m.id, m.displayName])));
        setSaved(savedBoats);
        if (nextForm) setForm(nextForm);
        markSaved((existing || quiet) && nextForm ? detailsOf(nextForm) : null);
        setLoaded(true);
      } catch (e) {
        if (current) setLoadError(`Couldn’t load the outing. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, args.sessionId, seed.practiceId, seed.eventId, tries]);

  const reload = useCallback(() => {
    setLoaded(false);
    setTries((n) => n + 1);
  }, []);

  /** Saves the details if they changed (or the session doesn't exist yet) and returns its id; null with the reason shown. */
  const ensureSaved = useCallback(async (): Promise<string | null> => {
    while (inFlight.current) await inFlight.current.catch(() => undefined);
    const f = formRef.current;
    failure.current = null;
    if (!hasTitle(f)) {
      failure.current = NO_TITLE;
      setError(NO_TITLE);
      return null;
    }
    if (idRef.current && savedRef.current === detailsOf(f)) return idRef.current;
    const job = (async () => {
      try {
        const link = linkRef.current;
        if (quiet && idRef.current === null) {
          // Another coach may have made it since this page opened: show theirs rather than make a second.
          const already = link.practiceId ? await sessionForPractice(db(), link.practiceId) : link.eventId ? await sessionForEvent(db(), link.eventId) : null;
          if (already) {
            failure.current = "Another coach has just made this outing. It’s shown now, so try again.";
            setError(failure.current);
            callbacks.current.onExisting?.(already.id);
            return null;
          }
        }
        const result = await saveWaterSession(db(), idRef.current, toDraft(f, link.practiceId, link.eventId));
        const isNew = idRef.current === null;
        idRef.current = result.id;
        setSessionId(result.id);
        markSaved(detailsOf(f));
        // The database may have linked a practice at this time; pick up its answers.
        linkRef.current = { practiceId: result.practiceId, eventId: result.eventId };
        setPracticeId(result.practiceId);
        setEventId(result.eventId);
        void applyAvailability(linkRef.current, false, () => mounted.current);
        callbacks.current.onChanged?.();
        setError(null);
        if (isNew && mounted.current) {
          // The address moving to the new session is this screen's own doing: leaving-guard stays out of it.
          ownNavigation.current = true;
          try {
            callbacks.current.onCreated?.(result.id);
          } finally {
            ownNavigation.current = false;
          }
        }
        return result.id;
      } catch (e) {
        failure.current = message(e) || "the outing wasn’t saved";
        setError(`Couldn’t save the outing. ${message(e)}`.trim());
        return null;
      }
    })();
    inFlight.current = job;
    try {
      return await job;
    } finally {
      inFlight.current = null;
    }
  }, [db, markSaved, applyAvailability, quiet]);

  // Leaving the screen keeps what was typed, as long as it has a title. Not before it has loaded (StrictMode's first cleanup).
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const f = formRef.current;
      if (!loadedRef.current || deleted.current || !hasTitle(f)) return;
      if (!unsaved(f, idRef.current, savedRef.current)) return;
      void ensureSaved().then((id) => {
        if (id === null) console.warn(`Couldn’t save the outing “${f.title}” when leaving it.`);
      });
    };
  }, [ensureSaved, unsaved]);

  const run = async <T,>(work: () => Promise<T>): Promise<T | null> => {
    setWorking(true);
    try {
      return await work();
    } finally {
      if (mounted.current) setWorking(false);
    }
  };

  const save = () => run(() => ensureSaved());

  const readBoats = async (id: string) => {
    const list = await boatsOfSessions(db(), [id]);
    if (mounted.current) setBoats(list);
  };

  const addSaved = (boat: SavedBoatRecord) =>
    run(async () => {
      const id = await ensureSaved();
      if (!id) return;
      try {
        await addSavedBoat(db(), boat.id, id);
        await readBoats(id);
        callbacks.current.onChanged?.();
        setError(null);
      } catch (e) {
        setError(`Couldn’t add the boat. ${message(e)}`.trim());
      }
    });

  const deleteBoat = (id: string) =>
    run(async () => {
      try {
        await deleteSessionBoat(db(), id);
        setBoats((list) => list.filter((b) => b.id !== id));
        callbacks.current.onChanged?.();
        setError(null);
      } catch (e) {
        setError(`Couldn’t delete the boat. ${message(e)}`.trim());
      }
    });

  /** Sends every boat not sent yet; true when done. */
  const send = async (): Promise<boolean> =>
    (await run(async () => {
      const id = await ensureSaved();
      if (!id) return false;
      try {
        await sendWaterSession(db(), id);
        if (quiet) await readBoats(id).catch(() => undefined);
        callbacks.current.onChanged?.();
        return true;
      } catch (e) {
        setError(`Couldn’t publish the boats. ${message(e)}`.trim());
        return false;
      }
    })) === true;

  const remove = async (): Promise<boolean> => {
    if (!idRef.current) {
      deleted.current = true;
      return true;
    }
    const id = idRef.current;
    return (await run(async () => {
      try {
        await deleteWaterSession(db(), id);
        deleted.current = true;
        callbacks.current.onChanged?.();
        return true;
      } catch (e) {
        setError(`Couldn’t delete the outing. ${message(e)}`.trim());
        return false;
      }
    })) === true;
  };

  /** Whether there is anything to save right now, read from refs so a navigation the page itself makes after saving isn't held. */
  const isDirty = useCallback((): boolean => {
    if (deleted.current || ownNavigation.current || !loadedRef.current) return false;
    const f = formRef.current;
    return unsaved(f, idRef.current, savedRef.current);
  }, [unsaved]);

  /** Leaving the page: saves now. Null when saved; otherwise the reason it wasn't, so the coach can choose to stay. */
  const saveBeforeLeaving = useCallback(async (): Promise<string | null> => {
    if (!isDirty()) return null;
    const id = await ensureSaved();
    return id === null ? failure.current ?? "the outing wasn’t saved" : null;
  }, [ensureSaved, isDirty]);

  const hasUnsavedChanges = unsaved(form, sessionId, savedDetails);

  return {
    form, setForm, sessionId, practiceId, eventId, boats, saved, names, available, cant, working, loaded, error, setError, loadError,
    hasUnsavedChanges, isDirty, saveBeforeLeaving, ensureSaved, save, addSaved, deleteBoat, send, remove, reload,
  };
}
