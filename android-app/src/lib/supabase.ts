import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** False when this build was made without its .env file, so the app can say so instead of crashing. */
export const isConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  if (!url || !key) throw new Error("This build has no server address. Copy .env.example to .env and build again.");
  const made = createClient(url, key, {
    auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" },
  });
  if (Platform.OS !== "web") {
    // Tokens are only refreshed while the app is on screen.
    AppState.addEventListener("change", (state) => {
      if (state === "active") void made.auth.startAutoRefresh();
      else void made.auth.stopAutoRefresh();
    });
  }
  client = made;
  return made;
}

/** The rows of an answer, or its error thrown. */
export function rowsOf<T>(answer: { data: unknown; error: unknown }): T {
  if (answer.error) throw answer.error;
  return answer.data as T;
}
