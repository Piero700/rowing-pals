import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissing, type Me, namesOf, type Row } from "./goData";

export type WaterFlagColour = "green" | "amber" | "red";
export interface WaterFlag {
  flag: WaterFlagColour;
  note: string | null;
}

/** The club's water flag, or null when none is up (or the database has none yet). */
export async function loadWaterFlag(client: SupabaseClient, clubId: string): Promise<WaterFlag | null> {
  const { data, error } = await client.from("clubs").select("water_flag, water_note").eq("id", clubId).maybeSingle();
  if (error || !data) return null;
  const row = data as Row;
  const flag = row.water_flag;
  if (flag !== "green" && flag !== "amber" && flag !== "red") return null;
  return { flag, note: ((row.water_note as string | null) ?? "").trim() || null };
}

/** "Water: Amber · crews of 8 and 4 only". */
export function waterText(w: WaterFlag): string {
  const name = w.flag === "green" ? "Green" : w.flag === "amber" ? "Amber" : "Red";
  return w.note ? `Water: ${name} · ${w.note}` : `Water: ${name}`;
}

/** A committee role shown to rowers: its title and who holds it. */
export interface ClubRole {
  id: string;
  title: string;
  person: string | null;
  duty: "welfare" | "safety" | null;
}

export interface ClubDocument {
  id: string;
  title: string;
  kind: "link" | "text";
  url: string | null;
  body: string | null;
}

export interface FleetChoice {
  id: string;
  kind: "boat" | "oars";
  name: string;
  boatType: string | null;
  out: boolean;
}

/** What the Your club card and page show. Each part is null where the database has none yet. */
export interface YourClub {
  roles: ClubRole[] | null;
  documents: ClubDocument[] | null;
  fleet: FleetChoice[] | null;
}

async function loadRoles(client: SupabaseClient, clubId: string): Promise<ClubRole[] | null> {
  const { data, error } = await client.from("club_committee").select("id, title, user_id, shown_to_rowers, duty, position")
    .eq("club_id", clubId).order("position");
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  // Coaches and admins can read every role; the rowers' page shows only those shown to rowers.
  const rows = ((data ?? []) as Row[]).filter((r) => r.shown_to_rowers === true);
  const names = await namesOf(client, rows.map((r) => r.user_id as string | null).filter((x): x is string => !!x));
  return rows.map((r) => ({
    id: r.id as string,
    title: r.title as string,
    person: r.user_id ? (names[r.user_id as string] || null) : null,
    duty: (r.duty as ClubRole["duty"]) ?? null,
  }));
}

async function loadDocuments(client: SupabaseClient, clubId: string): Promise<ClubDocument[] | null> {
  const { data, error } = await client.from("club_documents").select("id, title, kind, url, body, position").eq("club_id", clubId).order("position");
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id as string,
    title: r.title as string,
    kind: r.kind === "link" ? "link" : "text",
    url: (r.url as string | null) ?? null,
    body: (r.body as string | null) ?? null,
  }));
}

export async function loadFleet(client: SupabaseClient, clubId: string): Promise<FleetChoice[] | null> {
  const { data, error } = await client.from("fleet_items").select("id, kind, name, boat_type, condition, position").eq("club_id", clubId).order("position");
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id as string,
    kind: r.kind === "oars" ? "oars" : "boat",
    name: r.name as string,
    boatType: (r.boat_type as string | null) ?? null,
    out: r.condition === "out",
  }));
}

export async function loadYourClub(client: SupabaseClient, me: Me): Promise<YourClub> {
  if (!me.clubId) return { roles: null, documents: null, fleet: null };
  const quiet = <T,>(p: Promise<T | null>) => p.catch(() => null);
  const [roles, documents, fleet] = await Promise.all([
    quiet(loadRoles(client, me.clubId)),
    quiet(loadDocuments(client, me.clubId)),
    quiet(loadFleet(client, me.clubId)),
  ]);
  return { roles, documents, fleet };
}

/** Only http and https links open from the page. */
export const safeUrl = (url: string | null): string | null => (url && /^https?:\/\//i.test(url) ? url : null);

export const DAMAGE_BUCKET = "damage";

/** Uploads the photo to the rower's own folder in the damage bucket, then reports. A photo whose report fails is removed. */
export async function reportDamage(
  client: SupabaseClient,
  me: Pick<Me, "id">,
  report: { itemId: string; what: string; photo: Blob | null },
  now: () => number = Date.now,
): Promise<void> {
  let path: string | null = null;
  if (report.photo) {
    path = `${me.id.toLowerCase()}/damage-${now()}.jpg`;
    const { error } = await client.storage.from(DAMAGE_BUCKET).upload(path, report.photo, { contentType: "image/jpeg" });
    if (error) throw new Error("Couldn’t upload the photo. Try again, or send the report without it.");
  }
  const { error } = await client.rpc("report_damage", { p_item: report.itemId, p_what: report.what.trim(), p_photo_path: path, p_practice: null });
  if (error) {
    if (path) {
      try {
        await client.storage.from(DAMAGE_BUCKET).remove([path]);
      } catch {
        /* a photo left behind in their own folder is not worth an error */
      }
    }
    throw error;
  }
}
