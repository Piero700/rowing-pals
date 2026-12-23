import { useCallback, useEffect, useRef, useState } from "react";
import { messageFor } from "@web/auth/authService";

/**
 * Loads something for a screen, and again when `load` changes (wrap it in useCallback). Only the newest request counts, so
 * tapping quickly through filters can't leave an older answer on screen. What was there stays until the new answer comes.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; error: string | null; busy: boolean }>({ data: null, error: null, busy: true });
  const newest = useRef(0);
  const reload = useCallback(async () => {
    newest.current += 1;
    const mine = newest.current;
    setState((held) => ({ ...held, busy: true }));
    try {
      const data = await load();
      if (mine === newest.current) setState({ data, error: null, busy: false });
    } catch (e) {
      if (mine === newest.current) setState((held) => ({ ...held, error: messageFor(e), busy: false }));
    }
  }, [load]);
  useEffect(() => {
    void reload();
    return () => {
      newest.current += 1;
    };
  }, [reload]);
  return { ...state, reload };
}
