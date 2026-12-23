import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureProfileExists } from "@web/auth/authService";
import { MAX_LENGTH, MIN_LENGTH, normalised, problem } from "@web/rules/username";
import { setUsername, usernameAvailable } from "@web/setup/setupService";

export type NewAccount = { name: string; username: string; email: string; password: string; birthDate: string };

/** A username made from a display name ("Zoë Okafor-Reid" is "zoe.okafor.reid"). */
export function suggestedUsername(name: string): string {
  const plain = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const words = plain.split(/[^\p{L}\p{N}]+/u).map((word) => word.replace(/[^a-z0-9]/g, "")).filter(Boolean);
  const value = words.join(".").slice(0, MAX_LENGTH).replace(/\.+$/, "");
  return value.length >= MIN_LENGTH ? value : "rower";
}

/** Makes the account. True when it is signed in already; false when the emailed code comes next. */
export async function createAccount(client: SupabaseClient, account: NewAccount, now = new Date()): Promise<boolean> {
  const issue = problem(account.username);
  if (issue) throw new Error(issue);
  if (!(await usernameAvailable(client, account.username))) throw new Error("That username is taken. Try another.");
  const { data, error } = await client.auth.signUp({
    email: account.email.trim().toLowerCase(),
    password: account.password,
    options: {
      data: {
        display_name: account.name.trim(),
        username: normalised(account.username),
        birth_date: account.birthDate,
        terms_accepted_at: now.toISOString(),
      },
    },
  });
  if (error) throw error;
  if (!data.session) return false;
  await finishProfile(client);
  return true;
}

/** Makes the profile after sign-up, with the username chosen then. If someone took it meanwhile, the app asks for another. */
export async function finishProfile(client: SupabaseClient): Promise<void> {
  await ensureProfileExists(client);
  const { data } = await client.auth.getSession();
  const user = data.session?.user;
  const chosen: unknown = user?.user_metadata.username;
  if (!user || typeof chosen !== "string" || problem(chosen)) return;
  const profile = await client.from("profiles").select("username").eq("id", user.id).maybeSingle();
  if (profile.error || profile.data?.username) return;
  await setUsername(client, chosen).catch(() => undefined);
}
