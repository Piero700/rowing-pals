// Port of Core/Services/AnnouncementService.swift (decision 75). Every write is the database function the iPhone calls,
// with its parameter names; a database error is thrown as an Error carrying the database's own message.
import type { SupabaseClient } from "@supabase/supabase-js";
import { call, iso, optStr, str, toError, type Json } from "../calendar/calendarService";
import type { Announcement } from "../rules/announcementRules";

function decode(row: Json): Announcement {
  return {
    id: str(row, "id"), clubId: str(row, "club_id"), heading: str(row, "heading"), message: optStr(row.message),
    expiresAt: new Date(str(row, "expires_at")), createdBy: optStr(row.created_by), createdAt: new Date(str(row, "created_at")),
  };
}

/** The club's announcements still on the Feed, or that came off it since `since`; newest first. */
export async function loadAnnouncements(client: SupabaseClient, clubId: string, since: Date): Promise<Announcement[]> {
  const { data, error } = await client.from("announcements").select("*").eq("club_id", clubId)
    .gte("expires_at", iso(since)).order("created_at", { ascending: false });
  if (error) throw toError(error);
  return ((data ?? []) as Json[]).map(decode);
}

export async function loadAnnouncement(client: SupabaseClient, id: string): Promise<Announcement> {
  const { data, error } = await client.from("announcements").select("*").eq("id", id).single();
  if (error) throw toError(error);
  return decode(data as Json);
}

/** Who wrote each one, by id; a name that can't be read is left out. */
export async function loadAuthorNames(client: SupabaseClient, ids: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return {};
  const { data, error } = await client.from("profiles").select("id, display_name").in("id", unique);
  if (error) throw toError(error);
  return Object.fromEntries(((data ?? []) as Json[]).map((r) => [str(r, "id"), str(r, "display_name")]));
}

export interface AnnouncementDraft {
  heading: string;
  message: string;
  expiresAt: Date;
}

const trimmed = (text: string): string | null => (text.trim() === "" ? null : text.trim());

/** Posts one; `alert` also tells every rower. Returns its id. */
export async function postAnnouncement(client: SupabaseClient, draft: AnnouncementDraft, alert: boolean): Promise<string> {
  const id = await call(client, "post_announcement", {
    p_heading: draft.heading.trim(), p_message: trimmed(draft.message), p_expires_at: iso(draft.expiresAt), p_alert: alert,
  });
  return String(id);
}

/** Changes one. The iPhone sends no alert with an edit, so editing never tells the rowers again. */
export async function updateAnnouncement(client: SupabaseClient, id: string, draft: AnnouncementDraft): Promise<void> {
  await call(client, "update_announcement", {
    p_announcement: id, p_heading: draft.heading.trim(), p_message: trimmed(draft.message), p_expires_at: iso(draft.expiresAt),
  });
}

export async function deleteAnnouncement(client: SupabaseClient, id: string): Promise<void> {
  await call(client, "delete_announcement", { p_announcement: id });
}
