// The crewing screen's behaviour (CrewBoatViewModel): load the boat, who can sit in it and each rower's predicted 2k;
// the draft of its name, colour and crew; what the picker offers; and Save boat / Delete boat. Crewing does not save by
// itself (decision 70): the draft is kept until Save boat, and leaving with changes asks (`useUnsavedGuard`, in the page).
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { loadMembers } from "../calendar/calendarService";
import { loadRosterData } from "../predictions/rosterData";
import type { RosterData } from "../predictions/rosterData";
import { isoDay, isShowable } from "../predictions/predictionHistory";
import { usePredictions } from "../predictions/usePredictions";
import type { PredictionRunner } from "../predictions/usePredictions";
import * as BoatRules from "../rules/boatRules";
import type { BoatSeat, BoatType, Rigging } from "../rules/boatType";
import { ROWING_SIDE_LABELS } from "../rules/calendarTypes";
import type { ClubMember, RowerCategory, WaterSession } from "../rules/calendarTypes";
import { seatTimes } from "../rules/crewRules";
import * as Crew from "../rules/crewPicker";
import type { Candidate, CrewDraft, RosterInfo } from "../rules/crewPicker";
import {
  availabilityOf, boatsOfSessions, deleteSavedBoat, deleteSessionBoat, saveSavedBoat, saveSessionBoat, savedBoatById, sessionById,
} from "./boatService";
import type { SessionAvailability } from "./boatService";
import { normalisedColour } from "./drawing/boatPalette";

export type CrewMode =
  | { kind: "session"; sessionId: string; /** Null for a new boat. */ boatId: string | null }
  | { kind: "saved"; /** Null for a new saved boat. */ id: string | null };

export interface UseCrewBoatArgs {
  clubId: string;
  client?: SupabaseClient;
  mode: CrewMode;
  /** Rowers (Compare's "Crew a boat with these") to put at the top of the picker. */
  withIds?: readonly string[];
  /** Today, for a saved boat's predictions. */
  now?: Date;
  /** The prediction runner; keep it the same between renders. */
  runner?: PredictionRunner;
}

interface Form {
  name: string;
  colour: string | null;
  keepSaved: boolean;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const NO_IDS: readonly string[] = [];

/** Everything that makes a boat different from the one last loaded or saved. */
function snapshot(form: Form, crew: CrewDraft): string {
  return JSON.stringify([
    form.name, form.colour, form.keepSaved, crew.type, crew.rigging, crew.sides,
    [...crew.seats].sort((a, b) => a[0] - b[0]),
  ]);
}

const firstEmpty = (type: BoatType, seats: ReadonlyMap<number, string>): number | null =>
  BoatRules.seats(type).find((s) => !seats.has(s)) ?? null;

function fromBoat(boat: { boatType: BoatType; rigging: Rigging; sides: string | null; seats: readonly BoatSeat[] }): CrewDraft {
  const seats = new Map<number, string>();
  for (const seat of boat.seats) if (!seats.has(seat.seat)) seats.set(seat.seat, seat.userId);
  return { type: boat.boatType, rigging: boat.rigging, sides: boat.sides, seats, selectedSeat: firstEmpty(boat.boatType, seats) };
}

export function useCrewBoat({ clubId, client, mode, withIds = NO_IDS, now, runner }: UseCrewBoatArgs) {
  const db = useCallback(() => client ?? getSupabase(), [client]);
  const modeKey = mode.kind === "session" ? `s:${mode.sessionId}:${mode.boatId ?? "new"}` : `b:${mode.kind === "saved" ? mode.id ?? "new" : ""}`;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const [form, setForm] = useState<Form>({ name: "", colour: null, keepSaved: true });
  const [crew, setCrew] = useState<CrewDraft>(() => Crew.newCrewDraft());
  const [baseline, setBaseline] = useState<string>(() => snapshot({ name: "", colour: null, keepSaved: true }, Crew.newCrewDraft()));
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [rosterFailed, setRosterFailed] = useState(false);
  const [session, setSession] = useState<WaterSession | null>(null);
  const [availability, setAvailability] = useState<SessionAvailability | null>(null);
  const [otherBoats, setOtherBoats] = useState<Map<string, string>>(new Map());
  const [rosterData, setRosterData] = useState<RosterData | null>(null);
  const [asOf, setAsOf] = useState<Date>(() => startOfDay(now ?? new Date()));
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let current = true;
    setLoaded(false);
    setLoadError(null);
    setFinished(false);
    setError(null);
    (async () => {
      try {
        const supabase = db();
        const m = modeRef.current;
        const found = m.kind === "session" ? await sessionById(supabase, m.sessionId) : null;
        const day = startOfDay(found?.startsAt ?? now ?? new Date());
        let rosterMissing = false;
        const [people, roster, boats, answers, savedBoat] = await Promise.all([
          loadMembers(supabase, clubId),
          // Without the roster the picker shows no categories or predicted times, and says so.
          loadRosterData(supabase, clubId, day).catch(() => {
            rosterMissing = true;
            return null;
          }),
          m.kind === "session" ? boatsOfSessions(supabase, [m.sessionId]) : Promise.resolve([]),
          found ? availabilityOf(supabase, found) : Promise.resolve(null),
          m.kind === "saved" && m.id ? savedBoatById(supabase, m.id) : Promise.resolve(null),
        ]);
        if (!current) return;
        const others = new Map<string, string>();
        let nextForm: Form = { name: "", colour: null, keepSaved: true };
        let nextCrew = Crew.newCrewDraft();
        if (m.kind === "session") {
          for (const boat of boats) {
            if (boat.id === m.boatId) continue;
            for (const seat of boat.seats) others.set(seat.userId, boat.name);
          }
          const own = boats.find((b) => b.id === m.boatId);
          if (own) {
            nextForm = { name: own.name, colour: normalisedColour(own.colour), keepSaved: own.savedBoatId !== null };
            nextCrew = fromBoat(own);
          }
        } else if (savedBoat) {
          nextForm = { name: savedBoat.name, colour: normalisedColour(savedBoat.colour), keepSaved: true };
          nextCrew = fromBoat(savedBoat);
        }
        nextCrew = { ...nextCrew, selectedSeat: nextCrew.selectedSeat ?? firstEmpty(nextCrew.type, nextCrew.seats) };
        setMembers(people);
        setSession(found);
        setAvailability(answers);
        setOtherBoats(others);
        setRosterData(roster);
        setRosterFailed(rosterMissing);
        setAsOf(day);
        setForm(nextForm);
        setCrew(nextCrew);
        setBaseline(snapshot(nextForm, nextCrew));
        setLoaded(true);
      } catch (e) {
        if (!current) return;
        setLoadError(`Couldn’t load the boat. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // `now` only sets which day a saved boat's predictions are for; it never reloads the boat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, db, modeKey, tries]);

  // Each rower's showable prediction for the day of the session (or today, for a saved boat).
  const asOfs = useMemo(() => [asOf], [asOf]);
  const { predictions, error: predictionsError } = usePredictions(rosterData, asOfs, runner);

  const day = isoDay(asOf);
  const roster = useMemo(() => {
    const info = new Map<string, RosterInfo>();
    for (const profile of rosterData?.profiles ?? []) {
      info.set(profile.id, { category: profile.category as RowerCategory, prediction: predictions.get(profile.id)?.get(day) ?? null });
    }
    return info;
  }, [rosterData, predictions, day]);

  const seconds = useMemo(() => {
    const out = new Map<string, number>();
    for (const [id, entry] of roster) {
      const p = entry.prediction;
      if (p && isShowable(p) && p.predictedTotalTimeSeconds !== null && p.predictedTotalTimeSeconds !== undefined) out.set(id, p.predictedTotalTimeSeconds);
    }
    return out;
  }, [roster]);

  const inputs = useMemo(() => ({
    members, roster, available: availability ? availability.available : null,
    cant: availability ? availability.cant : new Map<string, string | null>(), otherBoats,
  }), [members, roster, availability, otherBoats]);

  const candidates: Candidate[] = useMemo(() => Crew.withFirst(Crew.candidates(crew, inputs), withIds), [crew, inputs, withIds]);
  const times = useMemo(() => seatTimes(crew.seats, seconds), [crew.seats, seconds]);

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  /** First names by seat, for the boat's buttons. A seat with someone who is no longer a member shows empty. */
  const names = useMemo(() => {
    const out = new Map<number, string>();
    for (const [seat, id] of crew.seats) {
      const person = byId.get(id);
      if (person) out.set(seat, BoatRules.firstName(person.displayName));
    }
    return out;
  }, [crew.seats, byId]);
  /** The line under each name: "Cox" or "Usually stroke side", else the seat's role, else the rower's own side. */
  const notes = useMemo(() => {
    const out = new Map<number, string>();
    for (const [seat, id] of crew.seats) {
      const person = byId.get(id);
      if (!person) continue;
      const note = BoatRules.seatNote(person.side, seat, Crew.sideOf(crew, seat))
        ?? BoatRules.role(seat, crew.type)
        ?? (person.side ? (person.side === "both" ? "Both sides" : ROWING_SIDE_LABELS[person.side]) : null);
      if (note) out.set(seat, note);
    }
    return out;
  }, [crew, byId]);

  const answered = availability !== null;
  const unanswered = Crew.unansweredCount(inputs);
  const dirty = loaded && !finished && snapshot(form, crew) !== baseline;
  const issue = Crew.problem(form.name);
  const isNew = mode.kind === "session" ? mode.boatId === null : mode.id === null;

  const save = useCallback(async () => {
    if (issue !== null || saving) return;
    setSaving(true);
    setError(null);
    const draft = {
      name: form.name,
      setup: Crew.setupOf(crew),
      seats: [...crew.seats].map(([seat, userId]) => ({ seat, userId })).sort((a, b) => a.seat - b.seat),
      colour: normalisedColour(form.colour),
    };
    try {
      const m = modeRef.current;
      if (m.kind === "session") await saveSessionBoat(db(), m.boatId, m.sessionId, draft, form.keepSaved);
      else await saveSavedBoat(db(), m.id, draft);
      setBaseline(snapshot(form, crew));
      setFinished(true);
    } catch (e) {
      // The database's own words ("Ben is already in M1 four."); the draft stays on screen.
      setError(`Couldn’t save the boat. ${message(e)}`.trim());
    } finally {
      setSaving(false);
    }
  }, [db, form, crew, issue, saving]);

  const remove = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const m = modeRef.current;
      if (m.kind === "session") {
        if (m.boatId) await deleteSessionBoat(db(), m.boatId);
      } else if (m.id) {
        await deleteSavedBoat(db(), m.id);
      }
      setFinished(true);
    } catch (e) {
      setError(`Couldn’t delete the boat. ${message(e)}`.trim());
    } finally {
      setSaving(false);
    }
  }, [db, saving]);

  return {
    loaded, loadError, reload: () => setTries((n) => n + 1),
    isNew, isSessionBoat: mode.kind === "session", session,
    form,
    setName: (name: string) => setForm((f) => ({ ...f, name })),
    setColour: (colour: string | null) => setForm((f) => ({ ...f, colour })),
    setKeepSaved: (keepSaved: boolean) => setForm((f) => ({ ...f, keepSaved })),
    crew,
    setType: (type: BoatType) => setCrew((c) => Crew.changeType(c, type)),
    setRigging: (rigging: Rigging) => setCrew((c) => Crew.changeRigging(c, rigging)),
    flip: (seat: number) => setCrew((c) => Crew.flip(c, seat)),
    selectSeat: (seat: number) => setCrew((c) => ({ ...c, selectedSeat: seat })),
    choose: (id: string) => setCrew((c) => Crew.choose(c, id)),
    emptySeat: () => setCrew((c) => Crew.empty(c)),
    swap: (a: number, b: number) => setCrew((c) => Crew.swap(c, a, b)),
    names, notes, times, candidates,
    pickerTitle: Crew.pickerTitle(crew),
    caption: Crew.availabilityCaption(session, answered),
    note: unanswered === null ? null : Crew.unansweredNote(unanswered),
    problem: issue,
    dirty, saving, error, finished, save, remove, predictionsError, rosterFailed,
    memberName: (id: string) => byId.get(id)?.displayName ?? null,
  };
}
