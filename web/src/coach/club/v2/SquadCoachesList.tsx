import type { SupabaseClient } from "@supabase/supabase-js";
import { useRef, useState } from "react";
import { useCoachingTeam } from "../../shared/useCoachingTeam";
import { SquadCoachesDialog } from "./SquadCoachesDialog";

/** Under the Squads list in the new Club page: who coaches each squad. Owners and co-owners get a "Coaches" button on each
 * squad that opens the choice; everyone else reads the names. A squad's coaches are the club's coaches now: a stored coach
 * who isn't one any more isn't listed. */
export function SquadCoachesList({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  const team = useCoachingTeam(clubId, client);
  const [editing, setEditing] = useState<string | null>(null);
  const home = useRef<HTMLDivElement>(null);
  if (team.squads.length === 0) return null;
  const nameOf = new Map(team.coaches.map((c) => [c.id, c.name]));
  const squad = team.squads.find((s) => s.id === editing);
  return (
    <div className="squad-coaches" ref={home} tabIndex={-1}>
      <h3 className="pe-heading">Squad coaches</h3>
      <ul className="cm-list">
        {team.squads.map((s) => {
          const names = (team.squadCoaches.get(s.id) ?? []).map((id) => nameOf.get(id)).filter((n): n is string => !!n);
          return (
            <li key={s.id} className="cm-row">
              <span className="cm-who">
                <span className="cm-name">{s.name}</span>
                <span className="cm-detail">{names.length === 0 ? "No coaches yet" : names.join(", ")}</span>
              </span>
              {team.canManage && (
                <button type="button" className="cal-text-button" aria-label={`Coaches of ${s.name}`} onClick={() => setEditing(s.id)}>Coaches</button>
              )}
            </li>
          );
        })}
      </ul>
      {squad && (
        <SquadCoachesDialog
          key={squad.id}
          squadId={squad.id} squadName={squad.name} coaches={team.coaches}
          chosen={team.squadCoaches.get(squad.id) ?? []}
          kept={(team.storedSquadCoaches.get(squad.id) ?? []).filter((id) => !nameOf.has(id))}
          client={client} onSaved={team.reload} onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
