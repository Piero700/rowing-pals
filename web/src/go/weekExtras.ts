import type { SupabaseClient } from "@supabase/supabase-js";
import { loadWaterFlag, loadYourClub, type WaterFlag, type YourClub } from "./clubService";
import { loadFees } from "./feeService";
import { loadMe, type Me, type Row, todayKey } from "./goData";
import { loadMyRules, loadMySafety } from "./safetyService";
import { buildToDo, type ToDo } from "./todo";

/** What decision 137 adds around the rower's week: the water flag, the To do card and the Your club card. */
export interface WeekExtras {
  me: Me;
  /** The database has decision 137's tables: the race page's link shows. */
  available: boolean;
  water: WaterFlag | null;
  toDo: ToDo[];
  club: YourClub;
}

const quiet = <T,>(p: Promise<T>, fallback: T): Promise<T> => p.catch(() => fallback);

/** Whether the rower is crewed for, or said yes to, a race still to come (they need a British Rowing number for it). */
async function isRacing(client: SupabaseClient, me: Me, today: string): Promise<boolean> {
  const events = await client.rpc("my_events", { p_from: today });
  if (events.error) return false;
  const races = ((events.data ?? []) as Row[]).filter((e) => e.kind === "race").map((e) => e.id as string);
  if (races.length === 0) return false;
  const answers = await client.from("event_responses").select("event_id, answer").eq("user_id", me.id).in("event_id", races);
  if (!answers.error && ((answers.data ?? []) as Row[]).some((a) => a.answer === "yes")) return true;
  const sessions = await client.from("water_sessions").select("id").in("event_id", races);
  if (sessions.error || !sessions.data?.length) return false;
  const seats = await client.from("session_boats").select("id, session_boat_seats!inner(user_id)")
    .in("session_id", (sessions.data as Row[]).map((s) => s.id as string)).eq("session_boat_seats.user_id", me.id);
  return !seats.error && (seats.data ?? []).length > 0;
}

/** Never stops the week: anything missing or failing is left out. Null when even the rower can't be read. */
export async function loadWeekExtras(client: SupabaseClient, now: Date = new Date()): Promise<WeekExtras | null> {
  let me: Me;
  try {
    me = await loadMe(client);
  } catch {
    return null;
  }
  if (!me.clubId) return null;
  const today = todayKey(now);
  const [water, fees, safety, rules, racing, club] = await Promise.all([
    quiet(loadWaterFlag(client, me.clubId), null),
    quiet(loadFees(client, me), null),
    quiet(loadMySafety(client, me), null),
    quiet(loadMyRules(client, me), null),
    quiet(isRacing(client, me, today), false),
    quiet(loadYourClub(client, me), { roles: null, documents: null, fleet: null }),
  ]);
  return { me, available: fees !== null, water, toDo: buildToDo({ fees, safety, rules, category: me.category, racing, today }), club };
}
