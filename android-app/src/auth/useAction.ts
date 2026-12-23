import { useCallback, useState } from "react";
import { messageFor } from "@web/auth/authService";

/** Runs one thing at a time, keeping its "busy" and its error for the screen. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}
