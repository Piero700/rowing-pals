import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { loadTerms, loadWeekStart } from "../../calendar/calendarService";
import type { WeekStart } from "../../rules/calendarTypes";

/** "Set up your club": what an owner still has to do in a new club. Gone once there are terms and squads. The week always
 * has a first day (Monday unless changed), so that row says which and never keeps the card up by itself. */
export function SetUpClubCard({ clubId, hasSquads, client }: { clubId: string; hasSquads: boolean; client?: SupabaseClient }) {
  const [found, setFound] = useState<{ hasTerms: boolean; weekStart: WeekStart } | null>(null);
  useEffect(() => {
    let current = true;
    (async () => {
      const db = client ?? getSupabase();
      const [terms, weekStart] = await Promise.all([loadTerms(db, clubId), loadWeekStart(db, clubId)]);
      if (current) setFound({ hasTerms: terms.length > 0, weekStart });
    })().catch(() => undefined); // The card is a nudge: without its reads the home is as it was.
    return () => {
      current = false;
    };
  }, [client, clubId]);

  if (!found || (found.hasTerms && hasSquads)) return null;
  const steps = [
    { name: "Squads", done: hasSquads, now: hasSquads ? "Done" : "Who trains together", to: "/club#squads", action: "Add squads" },
    { name: "Term dates", done: found.hasTerms, now: found.hasTerms ? "Done" : "So attendance can be counted by term", to: "/club#season", action: "Add dates" },
    { name: "Week starts on", done: true, now: found.weekStart === "sunday" ? "Sunday" : "Monday", to: "/club#season", action: "Change" },
  ];
  return (
    <section className="ny-card ny-setup" aria-labelledby="ny-setup-title">
      <h2 id="ny-setup-title" className="ny-label">Set up your club</h2>
      <ul className="ny-lines">
        {steps.map((s) => (
          <li key={s.name} className="ny-setup-row">
            <span className="ny-setup-name">{s.name}</span>
            <span className="ny-setup-now">{s.now}</span>
            {(!s.done || s.name === "Week starts on") && <Link className="ny-fix" to={s.to}>{s.action}</Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}
