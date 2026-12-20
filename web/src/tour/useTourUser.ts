import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../lib/supabase";

/** The signed-in person's id, for remembering that they have seen the tour; null until known, and null for good if it
 *  can't be read (then there is no tour, rather than one on every visit). */
export function useTourUser(client?: SupabaseClient): string | null {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { data } = await (client ?? getSupabase()).auth.getSession();
        const id = data?.session?.user?.id ?? null;
        if (live) setUserId(id);
      } catch {
        /* no tour */
      }
    })();
    return () => {
      live = false;
    };
  }, [client]);
  return userId;
}

/** The tour starts by itself in the running app; a test run turns it on only where it tests the tour, so other screens'
 *  tests never find their page made inert under a card. */
export const STARTS_BY_ITSELF = import.meta.env.MODE !== "test";
