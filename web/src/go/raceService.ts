import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissing, type Me, namesOf, type Row } from "./goData";
import type { MyVehicle } from "./raceRules";

export interface RaceEvent {
  id: string;
  name: string;
  isRace: boolean;
  firstDay: string;
  lastDay: string;
  place: string | null;
  entryFeePence: number | null;
}

/** Travel: null where the database has none yet. */
export interface RaceTravel {
  published: boolean;
  vehicle: MyVehicle | null;
  passengers: string[];
  names: Record<string, string>;
}

export interface DriverAnswer {
  drives: "no" | "car" | null;
  seats: number | null;
}

export interface RaceDetail {
  event: RaceEvent;
  crews: { boatName: string; cox: boolean }[];
  travel: RaceTravel | null;
  driver: DriverAnswer | null;
}

async function loadEvent(client: SupabaseClient, id: string): Promise<{ event: RaceEvent; published: boolean | null } | null> {
  const base = "id, name, kind, first_day, last_day, place";
  let res = await client.from("club_events").select(`${base}, entry_fee_pence, travel_published_at`).eq("id", id).maybeSingle();
  let extras = true;
  if (res.error && isMissing(res.error)) {
    extras = false;
    res = await client.from("club_events").select(base).eq("id", id).maybeSingle();
  }
  if (res.error) throw res.error;
  if (!res.data) return null;
  const r = res.data as Row;
  return {
    event: {
      id: r.id as string,
      name: r.name as string,
      isRace: r.kind === "race",
      firstDay: r.first_day as string,
      lastDay: r.last_day as string,
      place: (r.place as string | null) ?? null,
      entryFeePence: extras ? ((r.entry_fee_pence as number | null) ?? null) : null,
    },
    published: extras ? r.travel_published_at !== null && r.travel_published_at !== undefined : null,
  };
}

/** The crews the rower is in on this race (the coach has sent them). */
async function loadCrews(client: SupabaseClient, me: Me, eventId: string): Promise<{ boatName: string; cox: boolean }[]> {
  const sessions = await client.from("water_sessions").select("id").eq("event_id", eventId);
  if (sessions.error || !sessions.data?.length) return [];
  const boats = await client.from("session_boats").select("id, name, session_boat_seats(seat, user_id)")
    .in("session_id", (sessions.data as Row[]).map((s) => s.id as string)).order("position");
  if (boats.error) return [];
  return ((boats.data ?? []) as Row[]).flatMap((b) => {
    const seat = ((b.session_boat_seats ?? []) as Row[]).find((s) => s.user_id === me.id);
    return seat ? [{ boatName: b.name as string, cox: seat.seat === 0 }] : [];
  });
}

async function loadTravel(client: SupabaseClient, me: Me, eventId: string, published: boolean): Promise<RaceTravel | null> {
  if (!published) return { published: false, vehicle: null, passengers: [], names: {} };
  const [vehicles, seats] = await Promise.all([
    client.from("race_vehicles").select("id, kind, label, driver_id, leaves_at, leaves_from, load_at, note").eq("event_id", eventId),
    client.from("race_seats").select("vehicle_id, user_id").eq("event_id", eventId),
  ]);
  if (vehicles.error) {
    if (isMissing(vehicles.error)) return null;
    throw vehicles.error;
  }
  if (seats.error) {
    if (isMissing(seats.error)) return null;
    throw seats.error;
  }
  const seatRows = (seats.data ?? []) as Row[];
  const mySeat = seatRows.find((s) => s.user_id === me.id)?.vehicle_id as string | undefined;
  // A coach reading their own /go sees every vehicle: theirs is the one they drive or sit in.
  const v = ((vehicles.data ?? []) as Row[]).find((x) => x.driver_id === me.id || x.id === mySeat);
  if (!v) return { published: true, vehicle: null, passengers: [], names: {} };
  const passengers = seatRows.filter((s) => s.vehicle_id === v.id).map((s) => s.user_id as string);
  const names = await namesOf(client, [...passengers, (v.driver_id as string | null) ?? ""]);
  return {
    published: true,
    vehicle: {
      kind: v.kind as MyVehicle["kind"],
      label: (v.label as string | null) ?? null,
      driverId: (v.driver_id as string | null) ?? null,
      leavesAt: (v.leaves_at as string | null) ?? null,
      leavesFrom: (v.leaves_from as string | null) ?? null,
      loadAt: v.load_at ? new Date(v.load_at as string) : null,
      note: (v.note as string | null) ?? null,
    },
    passengers,
    names,
  };
}

async function loadDriver(client: SupabaseClient, me: Me, eventId: string): Promise<DriverAnswer | null> {
  const { data, error } = await client.from("race_drivers").select("drives, seats").eq("event_id", eventId).eq("user_id", me.id).maybeSingle();
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  const r = data as Row | null;
  return { drives: r?.drives === "car" ? "car" : r?.drives === "no" ? "no" : null, seats: (r?.seats as number | null) ?? null };
}

/** Null when the race isn't in the rower's club. */
export async function loadRace(client: SupabaseClient, me: Me, eventId: string): Promise<RaceDetail | null> {
  const found = await loadEvent(client, eventId);
  if (!found) return null;
  const [crews, travel, driver] = await Promise.all([
    loadCrews(client, me, eventId),
    found.published === null ? Promise.resolve(null) : loadTravel(client, me, eventId, found.published),
    found.published === null ? Promise.resolve(null) : loadDriver(client, me, eventId),
  ]);
  return { event: found.event, crews, travel, driver };
}

/** I can drive: No, or Car with how many seats (counting themselves). */
export async function answerDriving(client: SupabaseClient, eventId: string, drives: "no" | "car", seats: number | null): Promise<void> {
  const { error } = await client.rpc("race_driver_answer", { p_event: eventId, p_drives: drives, p_seats: drives === "car" ? seats : null });
  if (error) throw error;
}
