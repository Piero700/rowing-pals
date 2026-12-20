// The club's boats and oars for crewing (decision 137): which can be picked, and which are out of action. Null while
// loading, and for good before the migration has run, so crewing then looks as it always has.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { loadFleetItems } from "./fleetService";
import type { FleetItem } from "./fleetService";

export function useFleetItems(clubId: string, client?: SupabaseClient): FleetItem[] | null {
  const [items, setItems] = useState<FleetItem[] | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      let supabase: SupabaseClient;
      try {
        supabase = client ?? getSupabase();
      } catch {
        return;
      }
      const loaded = await loadFleetItems(supabase, clubId);
      if (live) setItems(loaded);
    })();
    return () => {
      live = false;
    };
  }, [clubId, client]);
  return items;
}
