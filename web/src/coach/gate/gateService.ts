import type { SupabaseClient } from "@supabase/supabase-js";

/** Makes the signed-in owner or co-owner a coach of their own club (the database refuses anyone else). */
export async function makeMeCoach(client: SupabaseClient): Promise<void> {
  const { data, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  const id = data.session?.user.id;
  if (!id) throw new Error("Not signed in.");
  const { error } = await client.rpc("set_club_coach", { p_user: id, p_on: true });
  if (error) throw error;
}

/** Whether the signed-in person is their club's safety officer (decision 137). A database without the club-management
 *  migration, or any failure, reads as no. */
export async function loadIsSafetyOfficer(client: SupabaseClient, clubId: string): Promise<boolean> {
  try {
    const { data, error } = await client.rpc("is_safety_officer", { p_club: clubId });
    return !error && data === true;
  } catch {
    return false;
  }
}
