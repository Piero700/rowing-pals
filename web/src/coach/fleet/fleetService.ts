// The club's fleet (decision 137): its boats and oars, damage reports, and which real boat a crew rows in. Reads go
// through RLS; every write is a database function from docs/migrations/2026-12-20-club-management.sql. Until that
// migration has run the tables and functions are missing: the loads give null and the Fleet stays hidden.
import type { SupabaseClient } from "@supabase/supabase-js";

export type FleetKind = "boat" | "oars";
/** OK, Damage reported, Out of action. */
export type FleetCondition = "ok" | "attention" | "out";

export interface FleetItem {
  id: string;
  kind: FleetKind;
  name: string;
  /** "8+", "4x", or for oars "8 + 1 spare". */
  boatType: string | null;
  make: string | null;
  crewWeight: string | null;
  condition: FleetCondition;
  conditionNote: string | null;
  outSince: Date | null;
  position: number;
}

export interface DamageReport {
  id: string;
  itemId: string;
  reportedBy: string | null;
  what: string;
  /** In the private damage bucket: "<reporter id>/<file>". */
  photoPath: string | null;
  practiceId: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
  /** "out" while it is out of action and not yet fixed. */
  resolution: "fixed" | "out" | null;
}

/** A crew in a fleet boat on an outing that hasn't ended (fleet_item_uses). */
export interface FleetUse {
  itemId: string;
  boatId: string;
  boatName: string;
  sessionId: string;
  practiceId: string | null;
  eventId: string | null;
  startsAt: Date;
  title: string;
}

export interface FleetData {
  items: FleetItem[];
  /** Reports not yet fixed, newest first. */
  openReports: DamageReport[];
  /** Soonest first. */
  uses: FleetUse[];
  /** Who reported, by id. */
  names: Map<string, string>;
  /** The titles of the sessions reports were made after, by practice id. */
  practiceTitles: Map<string, string>;
}

export interface FleetItemDraft {
  kind: FleetKind;
  name: string;
  boatType: string;
  make: string;
  crewWeight: string;
  condition: FleetCondition;
  conditionNote: string;
}

type Json = Record<string, unknown>;

/** A table, column or function the migration adds isn't there yet. */
const MISSING = new Set(["42P01", "PGRST205", "PGRST202", "42883", "42703", "PGRST204"]);
export const isMissing = (error: unknown): boolean => MISSING.has(String((error as { code?: unknown } | null)?.code ?? ""));

export function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  const text = (error as { message?: unknown } | null)?.message;
  return new Error(typeof text === "string" && text ? text : "Something went wrong.");
}

const NEEDS_UPDATE = "This needs the latest database update. Ask the club owner to run it.";

async function rpc(client: SupabaseClient, fn: string, args: Json): Promise<unknown> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw isMissing(error) ? new Error(NEEDS_UPDATE) : toError(error);
  return data;
}

const text = (v: unknown): string | null => (typeof v === "string" ? v : null);
const when = (v: unknown): Date | null => (typeof v === "string" ? new Date(v) : null);
const blank = (s: string): string | null => (s.trim() === "" ? null : s.trim());

const ITEM_COLUMNS = "id, kind, name, boat_type, make, crew_weight, condition, condition_note, out_since, position";
const REPORT_COLUMNS = "id, item_id, reported_by, what, photo_path, practice_id, created_at, resolved_at, resolution";

export function decodeItem(r: Json): FleetItem {
  return {
    id: String(r.id),
    kind: r.kind === "oars" ? "oars" : "boat",
    name: String(r.name ?? ""),
    boatType: text(r.boat_type),
    make: text(r.make),
    crewWeight: text(r.crew_weight),
    condition: r.condition === "attention" || r.condition === "out" ? r.condition : "ok",
    conditionNote: text(r.condition_note),
    outSince: when(r.out_since),
    position: typeof r.position === "number" ? r.position : 0,
  };
}

export function decodeReport(r: Json): DamageReport {
  return {
    id: String(r.id),
    itemId: String(r.item_id),
    reportedBy: text(r.reported_by),
    what: String(r.what ?? ""),
    photoPath: text(r.photo_path),
    practiceId: text(r.practice_id),
    createdAt: when(r.created_at) ?? new Date(0),
    resolvedAt: when(r.resolved_at),
    resolution: r.resolution === "fixed" || r.resolution === "out" ? r.resolution : null,
  };
}

export function decodeUse(r: Json): FleetUse {
  return {
    itemId: String(r.fleet_item_id),
    boatId: String(r.boat_id),
    boatName: String(r.boat_name ?? ""),
    sessionId: String(r.session_id),
    practiceId: text(r.practice_id),
    eventId: text(r.event_id),
    startsAt: when(r.starts_at) ?? new Date(0),
    title: String(r.title ?? ""),
  };
}

/** The club's boats and oars only; null until the migration has run (or when they can't be read at all). */
export async function loadFleetItems(client: SupabaseClient, clubId: string): Promise<FleetItem[] | null> {
  try {
    const { data, error } = await client.from("fleet_items").select(ITEM_COLUMNS).eq("club_id", clubId).order("position").order("name");
    if (error) return null;
    return ((data ?? []) as Json[]).map(decodeItem);
  } catch {
    return null;
  }
}

/** Everything the Fleet shows; null until the migration has run. */
export async function loadFleet(client: SupabaseClient, clubId: string): Promise<FleetData | null> {
  const items = await loadFleetItems(client, clubId);
  if (items === null) return null;
  const [reports, uses] = await Promise.all([
    client.from("damage_reports").select(REPORT_COLUMNS).eq("club_id", clubId).is("resolved_at", null).order("created_at", { ascending: false }),
    client.rpc("fleet_item_uses", { p_items: null }),
  ]);
  if (reports.error) {
    if (isMissing(reports.error)) return null;
    throw toError(reports.error);
  }
  if (uses.error) {
    if (isMissing(uses.error)) return null;
    throw toError(uses.error);
  }
  const openReports = ((reports.data ?? []) as Json[]).map(decodeReport);
  const useList = ((uses.data ?? []) as Json[]).map(decodeUse).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const people = [...new Set(openReports.flatMap((r) => (r.reportedBy ? [r.reportedBy] : [])))];
  const practices = [...new Set(openReports.flatMap((r) => (r.practiceId ? [r.practiceId] : [])))];
  const names = new Map<string, string>();
  const practiceTitles = new Map<string, string>();
  // Extras: a report whose reporter or session can't be read still shows.
  if (people.length > 0) {
    const { data } = await client.from("profiles").select("id, display_name").in("id", people);
    for (const p of (data ?? []) as Json[]) if (typeof p.display_name === "string") names.set(String(p.id), p.display_name);
  }
  if (practices.length > 0) {
    const { data } = await client.from("practices").select("id, title").in("id", practices);
    for (const p of (data ?? []) as Json[]) if (typeof p.title === "string" && p.title.trim() !== "") practiceTitles.set(String(p.id), p.title);
  }
  return { items, openReports, uses: useList, names, practiceTitles };
}

/** A damage photo's address for an hour; null when it can't be read. */
export async function damagePhotoUrl(client: SupabaseClient, path: string): Promise<string | null> {
  try {
    const { data, error } = await client.storage.from("damage").createSignedUrl(path, 3600);
    if (error || !data) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

// MARK: - Writes

/** Adds (`id` null) or changes a boat or oars; returns its id. */
export async function saveFleetItem(client: SupabaseClient, id: string | null, draft: FleetItemDraft, position: number | null = null): Promise<string> {
  return (await rpc(client, "save_fleet_item", {
    p_item: id,
    p_kind: draft.kind,
    p_name: draft.name.trim(),
    p_boat_type: blank(draft.boatType),
    p_make: blank(draft.make),
    p_crew_weight: draft.kind === "boat" ? blank(draft.crewWeight) : null,
    p_condition: draft.condition,
    p_condition_note: blank(draft.conditionNote),
    p_position: position,
  })) as string;
}

export async function deleteFleetItem(client: SupabaseClient, id: string): Promise<void> {
  await rpc(client, "delete_fleet_item", { p_item: id });
}

/** Fixed: back to OK once no other report is open. Out of action: nobody can crew it, and the coaches of outings it's in are told. */
export async function resolveDamage(client: SupabaseClient, reportId: string, resolution: "fixed" | "out"): Promise<void> {
  await rpc(client, "resolve_damage", { p_report: reportId, p_resolution: resolution });
}

/** Which real boat a crewed boat is; null for none. */
export async function setBoatFleetItem(client: SupabaseClient, boatId: string, itemId: string | null): Promise<void> {
  await rpc(client, "set_boat_fleet_item", { p_boat: boatId, p_item: itemId });
}

/** Which real boat a saved crew rows in; null for none. */
export async function setSavedBoatFleetItem(client: SupabaseClient, savedId: string, itemId: string | null): Promise<void> {
  await rpc(client, "set_saved_boat_fleet_item", { p_saved: savedId, p_item: itemId });
}
