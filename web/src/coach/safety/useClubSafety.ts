import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { owedByPerson, type SafetyDetails, type SafetyRules } from "./safetyRules";
import { loadAccess, loadClubFeeRows, loadSafetyDetails, loadSafetyRules, message, type SafetyAccess } from "./safetyService";

/** The club's safety details for the Rowers table: never medical notes. */
export interface ClubSafety {
  access: SafetyAccess;
  details: Map<string, SafetyDetails>;
  rules: SafetyRules;
  /** What each person still owes, for admins; null for anyone else (or when fees aren't there yet). */
  owed: Map<string, number> | null;
}

export interface ClubSafetyState {
  /** Null while loading, when the migration hasn't run, or when the caller can't see safety details. */
  safety: ClubSafety | null;
  /** The migration hasn't run, or the caller may not see safety: the new parts hide. */
  hidden: boolean;
  error: string | null;
  reload: () => void;
}

/** Reads what the Rowers table and a rower's Safety tab need. Hidden, never an error, when the migration hasn't run. */
export function useClubSafety(clubId: string, client?: SupabaseClient): ClubSafetyState {
  const [safety, setSafety] = useState<ClubSafety | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true;
    setError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const access = await loadAccess(db, clubId);
        if (access === null || !access.canManage) {
          if (current) {
            setHidden(true);
            setSafety(null);
          }
          return;
        }
        const [details, rules, fees] = await Promise.all([
          loadSafetyDetails(db, null),
          loadSafetyRules(db, clubId),
          access.isAdmin ? loadClubFeeRows(db, clubId) : Promise.resolve(null),
        ]);
        if (!current) return;
        if (details === null || rules === null) {
          setHidden(true);
          setSafety(null);
          return;
        }
        setHidden(false);
        setSafety({ access, details, rules, owed: fees === null ? null : owedByPerson(fees) });
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);

  const reload = useCallback(() => setTries((n) => n + 1), []);
  return { safety, hidden, error, reload };
}
