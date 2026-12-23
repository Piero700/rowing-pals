import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureProfileExists } from "@web/auth/authService";

/** Signs in with Google in a browser sheet. False when the person closed it. */
export async function continueWithGoogle(client: SupabaseClient): Promise<boolean> {
  const redirectTo = Linking.createURL("auth-callback", { scheme: "rowingpals" }).replace(":///", "://");
  const { data, error } = await client.auth.signInWithOAuth({ provider: "google", options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return false;
  const { queryParams } = Linking.parse(result.url);
  const code = queryParams?.code;
  if (typeof code !== "string") {
    const why = queryParams?.error_description;
    throw new Error(typeof why === "string" ? why : "Google didn’t send what we need to sign you in. Please try again.");
  }
  const exchanged = await client.auth.exchangeCodeForSession(code);
  if (exchanged.error) throw exchanged.error;
  await ensureProfileExists(client);
  return true;
}
