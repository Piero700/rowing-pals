import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Loads a page's data, ignoring a slow earlier load that finishes after a newer one. */
export function usePageLoad<T>(read: (client: SupabaseClient) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const readRef = useRef(read);
  readRef.current = read;
  const reload = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const next = await readRef.current(getSupabase());
      if (ticket !== latest.current) return;
      setData(next);
      setFailed(false);
    } catch {
      if (ticket === latest.current) setFailed(true);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, failed, reload };
}
