import type { SupabaseClient } from "@supabase/supabase-js";
import { iso } from "../calendar/calendarService";
import { eventBoard, type ErgEvent, type ErgEventResult } from "../rules/challengeRules";

// Erg events (ErgEventService.swift; decision 91; docs/migrations/2026-10-18-challenges-and-erg-events.sql, with
// erg_event_board as docs/migrations/2026-11-17-private-posts.sql leaves it).

const columns = "id, club_id, title, distance_m, duration_ms, starts_at, ends_at";

interface Row {
  id: string;
  club_id: string;
  title: string;
  distance_m: number | null;
  duration_ms: number | null;
  starts_at: string;
  ends_at: string;
}

const toEvent = (r: Row): ErgEvent => ({
  id: r.id, clubId: r.club_id, title: r.title, distanceM: r.distance_m ?? null, durationMs: r.duration_ms ?? null,
  startsAt: new Date(r.starts_at), endsAt: new Date(r.ends_at),
});

/** The club's erg events, the latest first. */
export async function loadErgEvents(client: SupabaseClient, clubId: string): Promise<ErgEvent[]> {
  const { data, error } = await client.from("erg_events").select(columns).eq("club_id", clubId).order("starts_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toEvent);
}

export async function loadErgEvent(client: SupabaseClient, id: string): Promise<ErgEvent> {
  const { data, error } = await client.from("erg_events").select(columns).eq("id", id).single();
  if (error) throw error;
  return toEvent(data as Row);
}

/** Each rower's best piece counted for it, in board order (erg_event_board). */
export async function loadBoard(client: SupabaseClient, event: ErgEvent): Promise<ErgEventResult[]> {
  const { data, error } = await client.rpc("erg_event_board", { p_event: event.id });
  if (error) throw error;
  const rows = ((data ?? []) as { user_id: string; display_name: string; gender: string | null; category: string | null; distance_m: number; time_ms: number }[]).map((r) => ({
    userId: r.user_id, displayName: r.display_name, gender: r.gender ?? null, category: r.category ?? null, distanceM: r.distance_m, timeMs: r.time_ms,
  }));
  return eventBoard(rows, event);
}

/** Whether the signed-in person rows (is_rower); an unreadable answer is yes, as on the iPhone. */
export async function loadViewerIsRower(client: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await client.from("profiles").select("is_rower").eq("id", userId).single();
  if (error) return true;
  return (data as { is_rower: boolean | null } | null)?.is_rower ?? true;
}

export interface ErgEventFields {
  title: string;
  distanceM: number | null;
  durationMs: number | null;
  startsAt: Date;
  endsAt: Date;
}

/** Saves an erg event, new (`id` null) or changed; returns its id. A distance sends no time. */
export async function saveErgEvent(client: SupabaseClient, id: string | null, f: ErgEventFields): Promise<string> {
  const { data, error } = await client.rpc("save_erg_event", {
    p_id: id,
    p_title: f.title.trim(),
    p_distance_m: f.distanceM,
    p_duration_ms: f.distanceM === null ? f.durationMs : null,
    p_starts: iso(f.startsAt),
    p_ends: iso(f.endsAt),
  });
  if (error) throw error;
  return data as string;
}

export async function deleteErgEvent(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc("delete_erg_event", { p_id: id });
  if (error) throw error;
}
