import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../../../lib/supabase";
import { planningReady } from "./planService";

const ask = async (client?: SupabaseClient) => {
  try {
    return await planningReady(client ?? getSupabase());
  } catch {
    return false;
  }
};

/** Whether copy, move and repeat can be offered: false until the database says it has them. */
export function usePlanning(client?: SupabaseClient): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    void ask(client).then((r) => current && setReady(r));
    return () => {
      current = false;
    };
  }, [client]);
  return ready;
}
