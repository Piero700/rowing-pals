// Port of Core/Services/BoatService.swift: water sessions, their boats and saved crews (decisions 67, 70). Reads are
// the iPhone's; every write is the database function the iPhone calls, with its parameter names, and a database
// error is thrown as an Error carrying the database's own message ("Ben is already in M1 four.") for the screen to
// show as it comes. Water sessions are decoded by calendarService's decodeWater, the one place that knows their columns.
import type { SupabaseClient } from "@supabase/supabase-js";
import { audiences, call, coachesNotRowing, decodeEventResponse, decodePracticeResponse, decodeWater, iso, optStr, paged, pagedIn, rowersOnly, str, toError } from "../calendar/calendarService";
import type { Json } from "../calendar/calendarService";
import type { WaterSession } from "../rules/calendarTypes";
import { BOAT_TYPES } from "../rules/boatType";
import type { BoatSeat, BoatSetup, BoatType, Rigging, SavedBoat } from "../rules/boatType";
import { normalisedColour } from "./drawing/boatPalette";

/** Core/Models/SessionBoat. */
export interface SessionBoat {
  id: string;
  sessionId: string;
  position: number;
  name: string;
  boatType: BoatType;
  rigging: Rigging;
  /** Custom rigging's seat sides, bow first (decision 74). */
  sides: string | null;
  savedBoatId: string | null;
  sentAt: Date | null;
  /** When it was last published, if its crew has changed since; null before the database keeps it (2026-12-15-boat-changed.sql). */
  lastSentAt: Date | null;
  /** "#RRGGBB" or null (decision 87). */
  colour: string | null;
  seats: BoatSeat[];
  /** The club's real boat it rows in (decision 137); null or missing before the migration has run. */
  fleetItemId?: string | null;
}

/** Core/Models/SavedBoat with everything the database holds, and how often it has been added to a session. */
export interface SavedBoatRecord extends SavedBoat {
  sides: string | null;
  colour: string | null;
  uses: number;
  /** The club's real boat it rows in (decision 137). */
  fleetItemId?: string | null;
}

/** BoatService.SessionDraft. */
export interface SessionDraft {
  title: string;
  startsAt: Date;
  endsAt: Date;
  meetAt: string;
  plan: string;
  practiceId: string | null;
  eventId: string | null;
}

/** BoatService.BoatDraft. */
export interface BoatDraft {
  name: string;
  setup: BoatSetup;
  seats: BoatSeat[];
  /** "#RRGGBB" or null (decision 87). */
  colour?: string | null;
}

/** Who can go to a session: its practice's Available or its race's yes, and who can't, with reasons and notes. */
export interface SessionAvailability {
  available: Set<string>;
  cant: Map<string, string | null>;
  /** What those who can make it added: "First hour". */
  notes: Map<string, string>;
}

const BOAT_COLUMNS = "*, session_boat_seats(seat, user_id)";
const SAVED_COLUMNS = "*, saved_boat_seats(seat, user_id), session_boats(count)";

const trimmed = (text: string): string | null => (text.trim() === "" ? null : text.trim());

// MARK: - Decoding

function decodeSeats(value: unknown): BoatSeat[] {
  if (!Array.isArray(value)) return [];
  return (value as Json[]).map((s) => {
    if (typeof s.seat !== "number") throw new Error("A seat has no number.");
    return { seat: s.seat, userId: str(s, "user_id") };
  });
}

function boatType(r: Json): BoatType {
  const v = r.boat_type;
  if (typeof v !== "string" || !BOAT_TYPES.includes(v as BoatType)) throw new Error(`${String(v)} isn’t a boat type.`);
  return v as BoatType;
}

const rigging = (r: Json): Rigging => (r.rigging === "bow" || r.rigging === "custom" ? r.rigging : "stroke");

export function decodeSessionBoat(r: Json): SessionBoat {
  return {
    id: str(r, "id"),
    sessionId: str(r, "session_id"),
    position: typeof r.position === "number" ? r.position : 0,
    name: str(r, "name"),
    boatType: boatType(r),
    rigging: rigging(r),
    sides: optStr(r.sides),
    savedBoatId: optStr(r.saved_boat_id),
    sentAt: typeof r.sent_at === "string" ? new Date(r.sent_at) : null,
    lastSentAt: typeof r.last_sent_at === "string" ? new Date(r.last_sent_at) : null,
    colour: optStr(r.colour),
    seats: decodeSeats(r.session_boat_seats),
    fleetItemId: optStr(r.fleet_item_id),
  };
}

export function decodeSavedBoat(r: Json): SavedBoatRecord {
  const counts = Array.isArray(r.session_boats) ? (r.session_boats as Json[]) : [];
  return {
    id: str(r, "id"),
    name: str(r, "name"),
    boatType: boatType(r),
    rigging: rigging(r),
    sides: optStr(r.sides),
    colour: optStr(r.colour),
    seats: decodeSeats(r.saved_boat_seats),
    uses: typeof counts[0]?.count === "number" ? counts[0].count : 0,
    fleetItemId: optStr(r.fleet_item_id),
  };
}

/** One row read with `.single()`: a database error is thrown with its message. */
async function one(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<Json> {
  const { data, error } = await query;
  if (error) throw toError(error);
  if (!data) throw new Error("That couldn’t be found.");
  return data as Json;
}

// MARK: - Reading

/** The club's water sessions starting on or after `from`, soonest first. */
export async function sessionsFrom(client: SupabaseClient, clubId: string, from: Date): Promise<WaterSession[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("water_sessions").select().eq("club_id", clubId).gte("starts_at", iso(from))
      .order("starts_at").order("id").range(a, b));
  return rows.map(decodeWater);
}

/** The club's water sessions between two instants (the Calendar's month). */
export async function sessionsBetween(client: SupabaseClient, clubId: string, from: Date, to: Date): Promise<WaterSession[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("water_sessions").select().eq("club_id", clubId).gte("starts_at", iso(from)).lt("starts_at", iso(to))
      .order("starts_at").order("id").range(a, b));
  return rows.map(decodeWater);
}

async function firstSessionWhere(client: SupabaseClient, column: "practice_id" | "event_id", id: string): Promise<WaterSession | null> {
  const { data, error } = await client.from("water_sessions").select().eq(column, id).order("starts_at").limit(1);
  if (error) throw toError(error);
  const first = ((data as Json[] | null) ?? [])[0];
  return first ? decodeWater(first) : null;
}

/** The water session already planned from a practice, if any: "Plan boats" opens it rather than making a second. */
export const sessionForPractice = (client: SupabaseClient, practiceId: string): Promise<WaterSession | null> =>
  firstSessionWhere(client, "practice_id", practiceId);

/** The water session already planned from a race, if any: "Crew boats" opens it rather than making a second. */
export const sessionForEvent = (client: SupabaseClient, eventId: string): Promise<WaterSession | null> =>
  firstSessionWhere(client, "event_id", eventId);

export async function sessionById(client: SupabaseClient, id: string): Promise<WaterSession> {
  return decodeWater(await one(client.from("water_sessions").select().eq("id", id).single()));
}

/** Every boat of these sessions with its crew, in order. */
export async function boatsOfSessions(client: SupabaseClient, ids: string[]): Promise<SessionBoat[]> {
  if (ids.length === 0) return [];
  return (await pagedIn(client, "session_boats", BOAT_COLUMNS, "session_id", ids, ["session_id", "position", "id"])).map(decodeSessionBoat);
}

export async function savedBoats(client: SupabaseClient, clubId: string): Promise<SavedBoatRecord[]> {
  const rows = await paged<Json>((a, b) =>
    client.from("saved_boats").select(SAVED_COLUMNS).eq("club_id", clubId).order("name").order("id").range(a, b));
  return rows.map(decodeSavedBoat);
}

export async function savedBoatById(client: SupabaseClient, id: string): Promise<SavedBoatRecord> {
  return decodeSavedBoat(await one(client.from("saved_boats").select(SAVED_COLUMNS).eq("id", id).single()));
}

const notesOf = (rows: readonly { userId: string; reason: string | null }[]) => new Map(rows.flatMap((r) => (r.reason ? [[r.userId, r.reason] as const] : [])));

/** Who said they can go to a session (its practice's Available, or its race's yes) and who said they can't, with
 * reasons; null when the session has neither to check against. */
export async function availabilityOf(client: SupabaseClient, session: Pick<WaterSession, "practiceId" | "eventId">): Promise<SessionAvailability | null> {
  if (session.practiceId) {
    const id = session.practiceId;
    const rows = await pagedIn(client, "attendance_responses", "practice_id, user_id, answer, reason, checked_in_at", "practice_id", [id], ["practice_id", "user_id"]);
    const responses = rows.map(decodePracticeResponse);
    const cant = new Map<string, string | null>();
    for (const r of responses) if (r.answer === "cant") cant.set(r.userId, r.reason);
    return { available: new Set(responses.filter((r) => r.answer === "going").map((r) => r.userId)), cant, notes: notesOf(responses.filter((r) => r.answer === "going")) };
  }
  if (session.eventId) {
    const id = session.eventId;
    const rows = await pagedIn(client, "event_responses", "event_id, user_id, answer, reason", "event_id", [id], ["event_id", "user_id"]);
    const responses = rows.map(decodeEventResponse);
    const cant = new Map<string, string | null>();
    for (const r of responses) if (!r.canCome) cant.set(r.userId, r.reason);
    return { available: new Set(responses.filter((r) => r.canCome).map((r) => r.userId)), cant, notes: notesOf(responses.filter((r) => r.canCome)) };
  }
  return null;
}

/** Everyone a session is for: its practice's or its race's rowers, as Who's coming counts them; null with neither. */
export async function invitedTo(
  client: SupabaseClient, clubId: string, session: Pick<WaterSession, "practiceId" | "eventId">, answers: SessionAvailability | null,
): Promise<Set<string> | null> {
  const id = session.practiceId ?? session.eventId;
  if (!id) return null;
  const [people, coaches] = await Promise.all([
    session.practiceId ? audiences(client, "practice_audiences", "p_practices", "practice_id", [id]) : audiences(client, "event_audiences", "p_events", "event_id", [id]),
    coachesNotRowing(client, clubId),
  ]);
  const answered = [...(answers?.available ?? []), ...(answers?.cant.keys() ?? [])].map((userId) => ({ userId }));
  return rowersOnly(people, coaches, { [id]: answered })[id] ?? new Set();
}

// MARK: - Water sessions

/** Saves a session, new (`id` null) or changed, then reads it again: the database may have linked a practice. */
export async function saveWaterSession(client: SupabaseClient, id: string | null, draft: SessionDraft): Promise<WaterSession> {
  const saved = await call(client, "save_water_session", {
    p_session: id,
    p_title: draft.title.trim(),
    p_starts_at: iso(draft.startsAt),
    p_ends_at: iso(draft.endsAt),
    p_meet_at: trimmed(draft.meetAt),
    p_plan: trimmed(draft.plan),
    p_practice: draft.practiceId,
    p_event: draft.eventId,
  });
  return sessionById(client, saved as string);
}

export async function deleteWaterSession(client: SupabaseClient, id: string): Promise<void> {
  await call(client, "delete_water_session", { p_session: id });
}

/** Sends every boat not sent yet; returns how many rowers were told. */
export async function sendWaterSession(client: SupabaseClient, id: string): Promise<number> {
  return (await call(client, "send_water_session", { p_session: id })) as number;
}

// MARK: - Boats

/** A crew as the database takes it: `[{"seat": 1, "user": "<uuid>"}]`. */
const seatParams = (seats: BoatSeat[]): Array<{ seat: number; user: string }> => seats.map((s) => ({ seat: s.seat, user: s.userId }));

/** What saving a boat does about saved crews: `boat` is the boat alone, `linked` a saved crew's boat, which stays linked
 * while the crew stays as it was, and `crew` keeps the boat as a saved crew or updates the one it came from. */
export type BoatSave = "boat" | "linked" | "crew";

export async function saveSessionBoat(client: SupabaseClient, id: string | null, session: string, draft: BoatDraft, as: BoatSave): Promise<string> {
  const params = {
    p_boat: id,
    p_session: session,
    p_name: draft.name.trim(),
    p_type: draft.setup.type,
    p_rigging: draft.setup.rigging,
    p_sides: draft.setup.sides,
    p_seats: seatParams(draft.seats),
    p_colour: normalisedColour(draft.colour),
  };
  if (as === "linked") {
    const { data, error } = await client.rpc("save_linked_boat", params);
    if (!error) return data as string;
    // Not there until 2026-12-15-boat-changed.sql has been run: the boat is saved, without its link.
    if (error.code !== "PGRST202" && error.code !== "42883") throw toError(error);
  }
  return (await call(client, "save_session_boat", { ...params, p_keep_saved: as === "crew" })) as string;
}

export async function deleteSessionBoat(client: SupabaseClient, id: string): Promise<void> {
  await call(client, "delete_session_boat", { p_boat: id });
}

/** Adds a saved boat to a session (anyone already in another of its boats is left out); returns the new boat's id. */
export async function addSavedBoat(client: SupabaseClient, saved: string, session: string): Promise<string> {
  return (await call(client, "add_saved_boat", { p_saved: saved, p_session: session })) as string;
}

// MARK: - Saved boats

export async function saveSavedBoat(client: SupabaseClient, id: string | null, draft: BoatDraft): Promise<string> {
  return (await call(client, "save_saved_boat", {
    p_saved: id,
    p_name: draft.name.trim(),
    p_type: draft.setup.type,
    p_rigging: draft.setup.rigging,
    p_sides: draft.setup.sides,
    p_seats: seatParams(draft.seats),
    p_colour: normalisedColour(draft.colour),
  })) as string;
}

export async function deleteSavedBoat(client: SupabaseClient, id: string): Promise<void> {
  await call(client, "delete_saved_boat", { p_saved: id });
}
