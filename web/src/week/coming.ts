import type { SupabaseClient } from "@supabase/supabase-js";

/** Who is coming to a session: how many are and can't, and the names of those who are. Never who can't, or why. */
export interface Coming {
  going: number;
  cant: number;
  names: string[];
}

/** By session. Null before the database has `session_coming` (decision 133): it keeps no note with Available then either. */
export async function loadComing(client: SupabaseClient, practiceIds: string[]): Promise<Record<string, Coming> | null> {
  const { data, error } = await client.rpc("session_coming", { p_practices: practiceIds });
  if (error) return null;
  return Object.fromEntries(((data ?? []) as Record<string, unknown>[]).map((r) => [
    r.practice_id as string, { going: r.going as number, cant: r.cant as number, names: (r.names as string[] | null) ?? [] },
  ]));
}

/** "11 coming · 2 can’t", or "No answers yet". */
export function comingText({ going, cant }: Coming): string {
  if (going === 0 && cant === 0) return "No answers yet";
  return [`${going} coming`, cant > 0 ? `${cant} can’t` : null].filter(Boolean).join(" · ");
}

/** "Jack, Tom and 1 more": someone coming whose name can't be shown is still counted. */
export function namesText({ going, names }: Coming): string {
  const unnamed = going - names.length;
  return unnamed > 0 ? `${names.join(", ")} and ${unnamed} more` : names.join(", ");
}
