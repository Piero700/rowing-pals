import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isSessionExpired } from "@web/setup/sessionExpired";
import { loadAccount, NO_ACCOUNT, type Account } from "./account";
import { forgetViewer } from "./viewer";
import { getSupabase, isConfigured } from "./supabase";

type Session = {
  /** Null while the first check is running. */
  account: Account | null;
  /** Why the first check failed (no connection); null when it worked. */
  error: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};
const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isConfigured) return setAccount(NO_ACCOUNT);
    try {
      forgetViewer();
      setAccount(await loadAccount(getSupabase()));
      setError(null);
    } catch (e) {
      if (isSessionExpired(e)) {
        await getSupabase().auth.signOut({ scope: "local" });
        setAccount(NO_ACCOUNT);
        return;
      }
      setError("Couldn’t reach Rowing Pals. Check your connection and try again.");
    }
  }, []);

  const signOut = useCallback(async () => {
    await getSupabase().auth.signOut({ scope: "local" });
    forgetViewer();
    setAccount(NO_ACCOUNT);
  }, []);

  useEffect(() => {
    void refresh();
    if (!isConfigured) return;
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setAccount(NO_ACCOUNT);
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  const value = useMemo(() => ({ account, error, refresh, signOut }), [account, error, refresh, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider above it.");
  return session;
}
