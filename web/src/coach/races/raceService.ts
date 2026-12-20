// Races (decision 137): every read through RLS and every write through the database functions of
// docs/migrations/2026-12-20-club-management.sql. A database error is thrown with the database's own message. Before the
// migration has run its tables, columns and functions are missing: then the new parts read as "not there" and hide.
import type { SupabaseClient } from "@supabase/supabase-js";
import { call, pagedIn, paged, str, optStr, toError, type Json } from "../calendar/calendarService";
import type { RowerCategory } from "../rules/calendarTypes";
import { raceNeedLines, type RaceNeedLine } from "./raceModel";
import type {
  BrRules, Driver, FeeStatus, FleetItem, Person, Race, RaceBoat, RaceData, RaceEntry, RaceFee, Vehicle, VehicleKind,
} from "./raceModel";

type Rows = PromiseLike<{ data: Json[] | null; error: unknown }>;

/** The codes PostgREST and Postgres give for a function, table or column that isn't there yet. */
const MISSING = new Set(["PGRST202", "42883", "42P01", "PGRST205", "42703", "PGRST204"]);

/** Whether an error says this build's database parts haven't been made yet. */
export function isMissing(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && MISSING.has(code);
}

/** A read of a part that may not exist yet: its value, or `fallback` when it doesn't. Any other error is thrown. */
async function optional<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (e) {
    if (isMissing(e)) return fallback;
    throw toError(e);
  }
}

/** `paged` keeps the error object's code: the rows, or the raw error thrown. */
async function rows(page: (from: number, to: number) => Rows): Promise<Json[]> {
  const out: Json[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

async function rowsIn(client: SupabaseClient, table: string, columns: string, column: string, ids: string[]): Promise<Json[]> {
  if (ids.length === 0) return [];
  const out: Json[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const group = ids.slice(i, i + 100);
    out.push(...await rows((a, b) => client.from(table).select(columns).in(column, group).range(a, b) as unknown as Rows));
  }
  return out;
}

const num = (v: unknown): number | null => (typeof v === "number" ? v : null);
const when = (v: unknown): Date | null => (typeof v === "string" ? new Date(v) : null);

// MARK: - Decoding

export function decodeRace(r: Json): Race {
  const squads = Array.isArray(r.event_squads) ? (r.event_squads as Json[]) : [];
  return {
    id: str(r, "id"),
    clubId: str(r, "club_id"),
    name: str(r, "name"),
    firstDay: str(r, "first_day"),
    lastDay: str(r, "last_day"),
    place: optStr(r.place),
    squadIds: squads.map((s) => str(s, "squad_id")),
    entriesCloseOn: optStr(r.entries_close_on),
    entryFeePence: num(r.entry_fee_pence),
    travelPublishedAt: when(r.travel_published_at),
  };
}

/** Whether a race row came back with this build's columns. */
export const hasRaceColumns = (r: Json): boolean => "entry_fee_pence" in r;

function decodeBoat(r: Json, eventOf: ReadonlyMap<string, string>): RaceBoat {
  const sessionId = str(r, "session_id");
  const seats = Array.isArray(r.session_boat_seats) ? (r.session_boat_seats as Json[]) : [];
  return {
    id: str(r, "id"),
    sessionId,
    eventId: eventOf.get(sessionId) ?? "",
    name: str(r, "name"),
    boatType: typeof r.boat_type === "string" ? r.boat_type : "",
    fleetItemId: optStr(r.fleet_item_id),
    seats: seats.filter((s) => typeof s.seat === "number" && typeof s.user_id === "string")
      .map((s) => ({ seat: s.seat as number, userId: s.user_id as string })).sort((a, b) => a.seat - b.seat),
  };
}

const category = (v: unknown): RowerCategory | null => (v === "novice" || v === "senior" ? v : null);

function decodeVehicle(r: Json, cargo: readonly Json[]): Vehicle {
  const id = str(r, "id");
  const mine = cargo.filter((c) => c.vehicle_id === id);
  const kind = str(r, "kind");
  return {
    id,
    eventId: str(r, "event_id"),
    kind: (kind === "trailer" || kind === "minibus" ? kind : "car") as VehicleKind,
    label: optStr(r.label),
    driverId: optStr(r.driver_id),
    seats: num(r.seats) ?? 0,
    leavesAt: typeof r.leaves_at === "string" ? r.leaves_at.slice(0, 5) : null,
    leavesFrom: optStr(r.leaves_from),
    loadAt: when(r.load_at),
    note: optStr(r.note),
    position: num(r.position) ?? 0,
    boatIds: mine.map((c) => optStr(c.boat_id)).filter((x): x is string => x !== null),
    itemIds: mine.map((c) => optStr(c.fleet_item_id)).filter((x): x is string => x !== null),
  };
}

const FEE_STATUSES: readonly FeeStatus[] = ["owed", "says_paid", "part_paid", "paid", "waived", "declined"];

// MARK: - Reads

/** The club's races, newest columns included when they're there. */
async function readRaces(client: SupabaseClient, clubId: string, eventId?: string): Promise<{ races: Race[]; columns: boolean }> {
  let raw: Json[];
  if (eventId) {
    const { data, error } = await client.from("club_events").select("*, event_squads(squad_id)").eq("id", eventId).single();
    if (error) throw toError(error);
    raw = [data as Json];
  } else {
    raw = await paged<Json>((a, b) =>
      client.from("club_events").select("*, event_squads(squad_id)").eq("club_id", clubId).eq("kind", "race")
        .order("first_day").order("id").range(a, b) as unknown as Rows);
  }
  return { races: raw.map(decodeRace), columns: raw.length === 0 || raw.every(hasRaceColumns) };
}

/** The races' boats, through their outings. */
async function readBoats(client: SupabaseClient, eventIds: string[]): Promise<RaceBoat[]> {
  const sessions = await pagedIn(client, "water_sessions", "id, event_id", "event_id", eventIds, ["starts_at", "id"]);
  const eventOf = new Map(sessions.map((s) => [str(s, "id"), str(s, "event_id")]));
  const boats = await pagedIn(client, "session_boats", "*, session_boat_seats(seat, user_id)", "session_id", [...eventOf.keys()], ["session_id", "position", "id"]);
  return boats.map((b) => decodeBoat(b, eventOf));
}

/** Everyone in the club, by id: names and categories for crews, drivers and passengers. */
export async function readPeople(client: SupabaseClient, clubId: string): Promise<Map<string, Person>> {
  const read = (columns: string) => paged<Json>((a, b) =>
    client.from("profiles").select(columns).eq("club_id", clubId).order("display_name").order("id").range(a, b) as unknown as Rows);
  let raw: Json[];
  try {
    raw = await read("id, display_name, category");
  } catch {
    raw = await read("id, display_name");
  }
  return new Map(raw.map((r) => [str(r, "id"), { id: str(r, "id"), name: optStr(r.display_name) ?? "Someone", category: category(r.category) }]));
}

/** The crews' British Rowing numbers. Null when they can't be read (before the migration, or not allowed). */
async function readNumbers(client: SupabaseClient, ids: string[]): Promise<Map<string, string> | null> {
  try {
    const raw = await rowsIn(client, "athlete_safety", "user_id, br_number", "user_id", ids);
    return new Map(raw.filter((r) => typeof r.br_number === "string" && r.br_number !== "").map((r) => [str(r, "user_id"), r.br_number as string]));
  } catch (e) {
    if (isMissing(e)) return null;
    throw toError(e);
  }
}

async function readRules(client: SupabaseClient, clubId: string): Promise<BrRules> {
  return optional(async () => {
    const raw = await rows((a, b) => client.from("club_safety_rules").select("category, needs_br_to_race").eq("club_id", clubId).range(a, b) as unknown as Rows);
    const out: BrRules = {};
    for (const r of raw) {
      const c = category(r.category);
      if (c && typeof r.needs_br_to_race === "boolean") out[c] = r.needs_br_to_race;
    }
    return out;
  }, {});
}

async function readEntries(client: SupabaseClient, eventIds: string[]): Promise<Map<string, RaceEntry> | null> {
  return optional(async () => {
    const raw = await rowsIn(client, "race_entries", "boat_id, category, entered_at", "event_id", eventIds);
    return new Map(raw.map((r) => [str(r, "boat_id"), { boatId: str(r, "boat_id"), category: optStr(r.category), enteredAt: when(r.entered_at) }]));
  }, null);
}

async function readFees(client: SupabaseClient, eventIds: string[]): Promise<Map<string, RaceFee>> {
  return optional(async () => {
    const raw = await rowsIn(client, "fees", "id, race_event_id, fee_members(user_id, status)", "race_event_id", eventIds);
    return new Map(raw.map((r): [string, RaceFee] => {
      const members = Array.isArray(r.fee_members) ? (r.fee_members as Json[]) : [];
      return [str(r, "race_event_id"), {
        id: str(r, "id"), eventId: str(r, "race_event_id"),
        members: members.map((m) => ({ userId: str(m, "user_id"), status: FEE_STATUSES.find((s) => s === m.status) ?? "owed" })),
      }];
    }));
  }, new Map());
}

/** The Races list, and what Needs doing works out from. */
export async function loadRaceData(client: SupabaseClient, clubId: string): Promise<RaceData & { columns: boolean }> {
  const { races, columns } = await readRaces(client, clubId);
  const ids = races.map((r) => r.id);
  const [boats, people, rules, entries, fees, vehicleRows] = await Promise.all([
    readBoats(client, ids), readPeople(client, clubId), readRules(client, clubId), readEntries(client, ids), readFees(client, ids),
    optional(() => rowsIn(client, "race_vehicles", "id, event_id", "event_id", ids), [] as Json[]),
  ]);
  const crew = [...new Set(boats.flatMap((b) => b.seats.map((s) => s.userId)))];
  const numbers = await readNumbers(client, crew);
  const vehicles = new Map<string, number>();
  for (const v of vehicleRows) vehicles.set(str(v, "event_id"), (vehicles.get(str(v, "event_id")) ?? 0) + 1);
  return { races, boats, people, rules, entries, fees, numbers, vehicles, columns };
}

/** Everything a race's Entries and Travel tabs show. `ready` is false before the migration: those tabs hide. */
export interface RaceDetail {
  ready: boolean;
  race: Race;
  boats: RaceBoat[];
  entries: Map<string, RaceEntry>;
  people: Map<string, Person>;
  numbers: Map<string, string> | null;
  rules: BrRules;
  fee: RaceFee | null;
  vehicles: Vehicle[];
  seats: { vehicleId: string; userId: string }[];
  drivers: Driver[];
  fleet: Map<string, FleetItem>;
  /** The caller is one of the club's admins: Add entry fee to Payments. */
  isAdmin: boolean;
}

export async function loadRaceDetail(client: SupabaseClient, clubId: string, eventId: string): Promise<RaceDetail> {
  const { races, columns } = await readRaces(client, clubId, eventId);
  const race = races[0];
  const [boats, people, rules, entries, fees, isAdmin] = await Promise.all([
    readBoats(client, [eventId]), readPeople(client, clubId), readRules(client, clubId), readEntries(client, [eventId]), readFees(client, [eventId]),
    isClubAdmin(client, clubId),
  ]);
  const ready = columns && entries !== null;
  const base: RaceDetail = {
    ready, race, boats, entries: entries ?? new Map(), people, numbers: null, rules, fee: fees.get(eventId) ?? null,
    vehicles: [], seats: [], drivers: [], fleet: new Map(), isAdmin,
  };
  if (!ready) return base;
  const [numbers, vehicleRows, seatRows, driverRows, fleetRows] = await Promise.all([
    readNumbers(client, [...new Set(boats.flatMap((b) => b.seats.map((s) => s.userId)))]),
    rowsIn(client, "race_vehicles", "*", "event_id", [eventId]).catch((e) => { throw toError(e); }),
    rowsIn(client, "race_seats", "vehicle_id, user_id", "event_id", [eventId]).catch((e) => { throw toError(e); }),
    rowsIn(client, "race_drivers", "user_id, drives, seats", "event_id", [eventId]).catch((e) => { throw toError(e); }),
    optional(() => rows((a, b) => client.from("fleet_items").select("id, kind, name, boat_type, condition").eq("club_id", clubId)
      .order("position").order("name").range(a, b) as unknown as Rows), [] as Json[]),
  ]);
  const cargo = await rowsIn(client, "race_vehicle_boats", "vehicle_id, boat_id, fleet_item_id", "vehicle_id", vehicleRows.map((v) => str(v, "id")))
    .catch((e) => { throw toError(e); });
  return {
    ...base,
    numbers,
    vehicles: vehicleRows.map((v) => decodeVehicle(v, cargo)).sort((a, b) => a.position - b.position),
    seats: seatRows.map((s) => ({ vehicleId: str(s, "vehicle_id"), userId: str(s, "user_id") })),
    drivers: driverRows.map((d) => ({ userId: str(d, "user_id"), drives: d.drives === "car" ? "car" : "no", seats: num(d.seats) })),
    fleet: new Map(fleetRows.map((f) => [str(f, "id"), {
      id: str(f, "id"), kind: f.kind === "oars" ? "oars" : "boat", name: str(f, "name"), boatType: optStr(f.boat_type),
      condition: f.condition === "out" ? "out" : f.condition === "attention" ? "attention" : "ok",
    } satisfies FleetItem])),
  };
}

/** Whether the caller is one of the club's admins (owner, co-owner or admin): no, when it can't be asked. */
export async function isClubAdmin(client: SupabaseClient, clubId: string): Promise<boolean> {
  try {
    const { data, error } = await client.rpc("is_club_admin", { p_club: clubId });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** A race's entries close and fee per seat, for its editor; null before the migration (the fields hide). */
export async function loadRaceMeta(client: SupabaseClient, eventId: string): Promise<{ entriesCloseOn: string | null; entryFeePence: number | null } | null> {
  try {
    const { data, error } = await client.from("club_events").select("entries_close_on, entry_fee_pence").eq("id", eventId).single();
    if (error) throw error;
    const r = data as Json;
    return { entriesCloseOn: optStr(r.entries_close_on), entryFeePence: num(r.entry_fee_pence) };
  } catch {
    return null;
  }
}

/** Whether races have entries close and a fee per seat yet (a new race's editor). */
export async function raceMetaAvailable(client: SupabaseClient): Promise<boolean> {
  try {
    const { error } = await client.from("club_events").select("entries_close_on, entry_fee_pence").limit(1);
    return !error;
  } catch {
    return false;
  }
}

// MARK: - Writes

export const saveRaceEntry = (client: SupabaseClient, boatId: string, category: string | null, entered: boolean) =>
  call(client, "save_race_entry", { p_boat: boatId, p_category: category, p_entered: entered }).then(() => undefined);

export const setRaceEntriesMeta = (client: SupabaseClient, eventId: string, closesOn: string | null, feePence: number | null) =>
  call(client, "set_race_entries_meta", { p_event: eventId, p_entries_close_on: closesOn, p_entry_fee_pence: feePence }).then(() => undefined);

export const addRaceFee = async (
  client: SupabaseClient, eventId: string, fee: { title: string | null; dueOn: string | null; howToPay: string | null; alert: boolean },
): Promise<string> =>
  (await call(client, "add_race_fee", { p_event: eventId, p_title: fee.title, p_due_on: fee.dueOn, p_how_to_pay: fee.howToPay, p_alert: fee.alert })) as string;

export interface VehicleDraft {
  kind: VehicleKind;
  label: string;
  driverId: string | null;
  seats: number;
  leavesAt: string;
  leavesFrom: string;
  loadAt: Date | null;
  note: string;
  boatIds: string[];
  itemIds: string[];
}

export const saveRaceVehicle = async (client: SupabaseClient, id: string | null, eventId: string, d: VehicleDraft): Promise<string> =>
  (await call(client, "save_race_vehicle", {
    p_vehicle: id, p_event: eventId, p_kind: d.kind, p_label: d.label.trim() || null, p_driver: d.driverId, p_seats: d.seats,
    p_leaves_at: d.leavesAt || null, p_leaves_from: d.leavesFrom.trim() || null, p_load_at: d.loadAt ? d.loadAt.toISOString() : null,
    p_note: d.note.trim() || null, p_boats: d.kind === "trailer" ? d.boatIds : [], p_items: d.kind === "trailer" ? d.itemIds : [],
  })) as string;

export const deleteRaceVehicle = (client: SupabaseClient, id: string) => call(client, "delete_race_vehicle", { p_vehicle: id }).then(() => undefined);

export const setRaceSeat = (client: SupabaseClient, eventId: string, userId: string, vehicleId: string | null) =>
  call(client, "set_race_seat", { p_event: eventId, p_user: userId, p_vehicle: vehicleId }).then(() => undefined);

export const publishRaceTravel = async (client: SupabaseClient, eventId: string): Promise<number> =>
  Number(await call(client, "publish_race_travel", { p_event: eventId })) || 0;

// MARK: - Needs doing

/** This week's Needs doing lines for races (entries closing within 14 days with crews not entered; crews with rowers
 * missing a British Rowing number), as plain data. None before the migration has run. */
export async function loadRaceNeedLines(client: SupabaseClient, clubId: string, today: Date = new Date()): Promise<RaceNeedLine[]> {
  return raceNeedLines(await loadRaceData(client, clubId), today);
}
