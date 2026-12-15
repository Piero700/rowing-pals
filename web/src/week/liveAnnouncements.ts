import type { SupabaseClient } from "@supabase/supabase-js";

/** A coach's notice that is still up. */
export interface WeekAnnouncement {
  id: string;
  heading: string;
  message: string | null;
  postedAt: Date;
}

/** The club's notices still up, newest first. The database gives a rower only those for everyone or their squads. They
 * never stop the week from showing. */
export async function loadLiveAnnouncements(client: SupabaseClient, clubId: string, now: Date): Promise<WeekAnnouncement[]> {
  const { data, error } = await client.from("announcements").select("id, heading, message, created_at")
    .eq("club_id", clubId).gt("expires_at", now.toISOString()).order("created_at", { ascending: false });
  if (error) return [];
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: r.id as string,
    heading: r.heading as string,
    message: (r.message as string | null) ?? null,
    postedAt: new Date(r.created_at as string),
  }));
}
