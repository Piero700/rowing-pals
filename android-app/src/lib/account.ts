import type { SupabaseClient } from "@supabase/supabase-js";
import { loadSetupState, SIGNED_OUT, type LoadedSetupState } from "@web/setup/setupService";
import { finishProfile } from "@/auth/signUp";
import { rowsOf } from "./supabase";

export type Account = LoadedSetupState & { userId: string | null; displayName: string; onboarded: boolean };
export const NO_ACCOUNT: Account = { ...SIGNED_OUT, userId: null, displayName: "", onboarded: false };

export type SetupStep = "signIn" | "username" | "birthDate" | "onboarding" | "app";

/** Where someone belongs next. A club is optional, so waiting for one doesn't hold anyone up. */
export function stepFor(account: Account): SetupStep {
  if (!account.signedIn) return "signIn";
  if (!account.username) return "username";
  if (!account.birthDate) return "birthDate";
  return account.onboarded ? "app" : "onboarding";
}

export async function loadAccount(client: SupabaseClient): Promise<Account> {
  const { data } = await client.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return NO_ACCOUNT;
  await finishProfile(client);
  const [setup, profile] = await Promise.all([
    loadSetupState(client),
    client.from("profiles").select("display_name, onboarded_at").eq("id", userId).maybeSingle(),
  ]);
  const row = rowsOf<{ display_name: string; onboarded_at: string | null } | null>(profile);
  return { ...setup, userId, displayName: row?.display_name ?? "", onboarded: Boolean(row?.onboarded_at) };
}
