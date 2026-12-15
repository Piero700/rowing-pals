import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { sessionById } from "./boatService";

/** The address an outing's boats had before sessions had a page of their own (decision 130): it opens the session's Boats
 * tab or the race. One that belongs to neither, or can't be read, shows `children`, which says what is wrong. With a boat ("new" for a new one), the
 * boat opens there. */
export function OutingAddress({ id, boatId = null, client, children }: { id: string; boatId?: string | null; client?: SupabaseClient; children: ReactNode }) {
  const { search } = useLocation();
  const [to, setTo] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let current = true;
    sessionById(client ?? getSupabase(), id).then(
      (s) => {
        if (!current) return;
        const asked = new URLSearchParams(search).get("with");
        if (boatId !== null) {
          const boat = boatId === "new" ? null : boatId;
          const ids = (asked ?? "").split(",").filter(Boolean);
          setTo(s.practiceId ? links.boatInSession(s.practiceId, id, boat, ids) : s.eventId ? links.boatInRace(s.eventId, id, boat, ids) : null);
          return;
        }
        const kept = asked ? `with=${asked}` : "";
        setTo(s.practiceId ? `${links.session(s.practiceId, "boats")}${kept ? `&${kept}` : ""}` : s.eventId ? links.crewBoats(s.eventId) : null);
      },
      () => current && setTo(null),
    );
    return () => {
      current = false;
    };
  }, [client, id, boatId, search]);
  if (to === undefined) return <p className="form-notice" aria-busy="true">Loading…</p>;
  return to === null ? <>{children}</> : <Navigate to={to} replace />;
}
