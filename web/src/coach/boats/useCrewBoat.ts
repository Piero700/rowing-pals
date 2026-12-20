// The crewing screen's behaviour (CrewBoatViewModel): load the boat, who can sit in it and each rower's predicted 2k;
// the draft of its name, colour and crew; what the picker offers; and Save boat / Delete boat. Crewing does not save by
// itself (decision 70): the draft is kept until Save boat or Save as crew, and leaving with changes asks (`useUnsavedGuard`, in the page).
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
import type { ClubMember, RowerCategory, WaterSession } from "../rules/calendarTypes";
import { seatTimes } from "../rules/crewRules";
import * as Crew from "../rules/crewPicker";
import type { Candidate, CandidateSort, CrewDraft, RosterInfo } from "../rules/crewPicker";
import {
  addSavedBoat, availabilityOf, boatsOfSessions, deleteSavedBoat, deleteSessionBoat, invitedTo, savedBoats as readSavedBoats, saveSavedBoat, saveSessionBoat, savedBoatById, sessionById,
} from "./boatService";
import type { SavedBoatRecord, SessionAvailability, SessionBoat } from "./boatService";
import { addableSavedBoats, publishState, seatMarks, seatedIn } from "./waterSessionModel";
import type { PublishState } from "./waterSessionModel";
import { normalisedColour } from "./drawing/boatPalette";
import { startOfDay } from "../rules/dates";
import { setBoatFleetItem, setSavedBoatFleetItem } from "../fleet/fleetService";

export type CrewMode =
  | { kind: "session"; sessionId: string; /** Null for a new boat. */ boatId: string | null }
  | { kind: "saved"; /** Null for a new saved boat. */ id: string | null };

export interface UseCrewBoatArgs {
  clubId: string;
  client?: SupabaseClient;
  mode: CrewMode;
  /** Rowers (Rowers' "Crew a boat") to put at the top of the picker. */
  withIds?: readonly string[];
  /** Today, for a saved boat's predictions. */
  now?: Date;
  /** The prediction runner; keep it the same between renders. */
  runner?: PredictionRunner;
}

interface Form {
  name: string;
  colour: string | null;
  /** The club's real boat the crew rows in (decision 137); null for none. */
  fleetItemId: string | null;
}

const NEW_FORM: Form = { name: "", colour: null, fleetItemId: null };

const message = (e: unknown) => (e instanceof Error ? e.message : "");
const NO_IDS: readonly string[] = [];

/** Everything that makes a boat different from the one last loaded or saved. */
function snapshot(form: Form, crew: CrewDraft): string {
  return JSON.stringify([
    form.name, form.colour, form.fleetItemId, crew.type, crew.rigging, crew.sides,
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

  const [form, setForm] = useState<Form>(NEW_FORM);
  const [crew, setCrew] = useState<CrewDraft>(() => Crew.newCrewDraft());
  const [baseline, setBaseline] = useState<string>(() => snapshot(NEW_FORM, Crew.newCrewDraft()));
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [rosterFailed, setRosterFailed] = useState(false);
  const [session, setSession] = useState<WaterSession | null>(null);
  const [availability, setAvailability] = useState<SessionAvailability | null>(null);
  const [invited, setInvited] = useState<ReadonlySet<string> | null>(null);
  /** The session's other boats, and who is in which. */
  const [others, setOthers] = useState<SessionBoat[]>([]);
  const [savedCrews, setSavedCrews] = useState<SavedBoatRecord[]>([]);
  /** The boat is a saved crew's: Save as crew updates that one. */
  const [fromCrew, setFromCrew] = useState(false);
  /** Whether the crew have been told, as it was last saved; null for a new boat or a saved crew. */
  const [published, setPublished] = useState<PublishState | null>(null);
  const [sort, setSort] = useState<CandidateSort>("fit");
  const [hideCant, setHideCant] = useState(false);
  const [rosterData, setRosterData] = useState<RosterData | null>(null);
  const [asOf, setAsOf] = useState<Date>(() => startOfDay(now ?? new Date()));
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  /** The boat a saved crew was just added as. */
  const [added, setAdded] = useState<string | null>(null);
  /** The fleet boat as last loaded or saved: Save links it only when it changes. */
  const fleetSaved = useRef<string | null>(null);
  /** A new boat already made by a Save whose fleet link then failed: the next Save changes it rather than making another. */
  const madeId = useRef<string | null>(null);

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
        const [people, roster, boats, [answers, asked], savedBoat, crews] = await Promise.all([
          loadMembers(supabase, clubId),
          // Without the roster the picker shows no categories or predicted times, and says so.
          loadRosterData(supabase, clubId, day).catch(() => {
            rosterMissing = true;
            return null;
          }),
          m.kind === "session" ? boatsOfSessions(supabase, [m.sessionId]) : Promise.resolve([]),
          (async (): Promise<[SessionAvailability | null, Set<string> | null]> => {
            if (!found) return [null, null];
            const given = await availabilityOf(supabase, found);
            return [given, await invitedTo(supabase, clubId, found, given)];
          })(),
          m.kind === "saved" && m.id ? savedBoatById(supabase, m.id) : Promise.resolve(null),
          // Only a new boat can start from one.
          m.kind === "session" && m.boatId === null ? readSavedBoats(supabase, clubId) : Promise.resolve([]),
        ]);
        if (!current) return;
        const rest = m.kind === "session" ? boats.filter((b) => b.id !== m.boatId) : [];
        let nextForm = NEW_FORM;
        let nextCrew = Crew.newCrewDraft();
        if (m.kind === "session") {
          const own = boats.find((b) => b.id === m.boatId);
          if (own) {
            nextForm = { name: own.name, colour: normalisedColour(own.colour), fleetItemId: own.fleetItemId ?? null };
            nextCrew = fromBoat(own);
          } else if (m.boatId !== null) {
            throw new Error("It may have been deleted.");
          } else if (answers) {
            const seated = new Set(rest.flatMap((b) => b.seats.map((s) => s.userId)));
            nextCrew = Crew.newCrewDraft(Crew.defaultType(people.filter((p) => answers.available.has(p.id) && !seated.has(p.id))));
          }
          setPublished(own ? publishState(own) : null);
          setFromCrew(own ? own.savedBoatId !== null : false);
        } else if (savedBoat) {
          nextForm = { name: savedBoat.name, colour: normalisedColour(savedBoat.colour), fleetItemId: savedBoat.fleetItemId ?? null };
          nextCrew = fromBoat(savedBoat);
        }
        nextCrew = { ...nextCrew, selectedSeat: nextCrew.selectedSeat ?? firstEmpty(nextCrew.type, nextCrew.seats) };
        setMembers(people);
        setSession(found);
        setAvailability(answers);
        // Rowers picked on Compare are offered whoever the session is for.
        setInvited(asked && new Set([...asked, ...withIds]));
        setOthers(rest);
        setSavedCrews(crews);
        setRosterData(roster);
        setRosterFailed(rosterMissing);
        setAsOf(day);
        fleetSaved.current = nextForm.fleetItemId;
        madeId.current = null;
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

  const otherBoats = useMemo(() => seatedIn(others), [others]);
  const inputs = useMemo(() => ({
    members, roster, invited, available: availability ? availability.available : null,
    cant: availability ? availability.cant : new Map<string, string | null>(), notes: availability?.notes, otherBoats,
  }), [members, roster, invited, availability, otherBoats]);

  const candidates: Candidate[] = useMemo(() => {
    const list = Crew.sortCandidates(Crew.candidates(crew, inputs), sort);
    return sort === "fit" ? Crew.withFirst(list, withIds) : list;
  }, [crew, inputs, sort, withIds]);
  const marks = useMemo(
    () => seatMarks([...crew.seats].map(([seat, userId]) => ({ seat, userId })), inputs.available, inputs.cant), [crew.seats, inputs]);
  const times = useMemo(() => seatTimes(crew.seats, seconds), [crew.seats, seconds]);

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  /** First names by seat, for the boat's tags. A seat with someone who is no longer a member shows empty. */
  const names = useMemo(() => {
    const out = new Map<number, string>();
    for (const [seat, id] of crew.seats) {
      const person = byId.get(id);
      if (person) out.set(seat, BoatRules.firstName(person.displayName));
    }
    return out;
  }, [crew.seats, byId]);
  /** Who is off their usual side ("Usually stroke side"), or a cox in a rowing seat. */
  const notes = useMemo(() => {
    const out = new Map<number, string>();
    for (const [seat, id] of crew.seats) {
      const person = byId.get(id);
      if (!person) continue;
      const note = BoatRules.seatNote(person.side, seat, Crew.sideOf(crew, seat));
      if (note) out.set(seat, note);
    }
    return out;
  }, [crew, byId]);

  const answered = availability !== null;
  const dirty = loaded && !finished && snapshot(form, crew) !== baseline;
  const isNew = mode.kind === "session" ? mode.boatId === null : mode.id === null;
  const issue = Crew.problem(form.name, mode.kind === "saved");
  /** What it's called if it is saved with no name. */
  const spareName = useMemo(() => Crew.defaultName(others.map((b) => b.name)), [others]);

  /** `asCrew` also keeps it as a saved crew. Without it a saved crew this boat came from stays as it was. */
  const save = useCallback(async (asCrew = false) => {
    if (issue !== null || saving) return;
    setSaving(true);
    setError(null);
    const draft = {
      name: form.name.trim() === "" ? spareName : form.name,
      setup: Crew.setupOf(crew),
      seats: [...crew.seats].map(([seat, userId]) => ({ seat, userId })).sort((a, b) => a.seat - b.seat),
      colour: normalisedColour(form.colour),
    };
    try {
      const m = modeRef.current;
      const known = m.kind === "session" ? m.boatId : m.id;
      const id = m.kind === "session"
        ? await saveSessionBoat(db(), known ?? madeId.current, m.sessionId, draft, asCrew ? "crew" : fromCrew ? "linked" : "boat")
        : await saveSavedBoat(db(), known ?? madeId.current, draft);
      if (!known) madeId.current = id;
      if (form.fleetItemId !== fleetSaved.current) {
        if (m.kind === "session") await setBoatFleetItem(db(), id, form.fleetItemId);
        else await setSavedBoatFleetItem(db(), id, form.fleetItemId);
        fleetSaved.current = form.fleetItemId;
      }
      setBaseline(snapshot(form, crew));
      setFinished(true);
    } catch (e) {
      // The database's own words ("Ben is already in M1 four."); the draft stays on screen.
      setError(`Couldn’t save the boat. ${message(e)}`.trim());
    } finally {
      setSaving(false);
    }
  }, [db, form, crew, issue, saving, spareName, fromCrew]);

  /** Adds a saved crew to the session as this new boat. */
  const addCrew = useCallback(async (saved: SavedBoatRecord) => {
    const m = modeRef.current;
    if (saving || m.kind !== "session") return;
    setSaving(true);
    setError(null);
    try {
      const id = await addSavedBoat(db(), saved.id, m.sessionId);
      // What was started here is left behind: the page moves to the crew's boat.
      setFinished(true);
      setAdded(id);
    } catch (e) {
      setError(`Couldn’t use ${saved.name}. ${message(e)}`.trim());
    } finally {
      setSaving(false);
    }
  }, [db, saving]);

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
    setFleetItem: (fleetItemId: string | null) => setForm((f) => ({ ...f, fleetItemId })),
    crew,
    setType: (type: BoatType) => setCrew((c) => Crew.changeType(c, type)),
    setRigging: (rigging: Rigging) => setCrew((c) => Crew.changeRigging(c, rigging)),
    flip: (seat: number) => setCrew((c) => Crew.flip(c, seat)),
    selectSeat: (seat: number) => setCrew((c) => ({ ...c, selectedSeat: seat })),
    choose: (id: string) => setCrew((c) => Crew.choose(c, id)),
    emptySeat: () => setCrew((c) => Crew.empty(c)),
    swap: (a: number, b: number) => setCrew((c) => Crew.swap(c, a, b)),
    names, notes, marks, times, candidates, sort, setSort, hideCant, setHideCant,
    pickerTitle: Crew.pickerTitle(crew),
    caption: Crew.availabilityCaption(session, answered),
    savedCrews: addableSavedBoats(savedCrews, others), otherBoats, available: inputs.available, cant: inputs.cant, addCrew, added, fromCrew, published, spareName,
    problem: issue,
    dirty, saving, error, finished, save, remove, predictionsError, rosterFailed,
    memberNames: useMemo(() => new Map(members.map((m) => [m.id, m.displayName])), [members]),
  };
}
