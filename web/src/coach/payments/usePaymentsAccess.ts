import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { loadPaymentsAccess } from "./feeService";

export interface PaymentsAccess {
  /** The answer has come back (or failed). */
  ready: boolean;
  /** An owner, co-owner or admin of the club, with the club-management migration run: the side bar shows Payments. */
  admin: boolean;
}

/** Whether Payments is for the signed-in person (decision 137: admins only). Anything that goes wrong, or a database
 *  without the migration, reads as no: the item stays hidden rather than showing a page that can't work. */
export function usePaymentsAccess(clubId: string | null | undefined, client?: SupabaseClient): PaymentsAccess {
  const [state, setState] = useState<PaymentsAccess>({ ready: false, admin: false });
  useEffect(() => {
    if (!clubId) {
      setState({ ready: true, admin: false });
      return;
    }
    let current = true;
    setState({ ready: false, admin: false });
    (async () => {
      let admin = false;
      try {
        admin = await loadPaymentsAccess(client ?? getSupabase(), clubId);
      } catch {
        admin = false;
      }
      if (current) setState({ ready: true, admin });
    })();
    return () => {
      current = false;
    };
  }, [clubId, client]);
  return state;
}
