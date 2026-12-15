import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { squadSummary } from "../rules/coachingRules";
import { loadClubMembers, loadSquads, type ClubPerson, type ClubSquad } from "./clubService";
import { SquadEditDialog } from "./SquadEditDialog";

/** Club → Squads (SquadsView, decision 39): each squad with how many rowers and who, opening to edit; a note on what
 * squads are for; New squad. The database refuses changes from anyone who isn't a coach, the owner or a co-owner. */
export function SquadsSection({ clubId, client, onChanged }: { clubId: string; client?: SupabaseClient; onChanged?: () => void }) {
  const [squads, setSquads] = useState<ClubSquad[] | null>(null);
  const [rowers, setRowers] = useState<ClubPerson[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The squad being edited: null for none, "new" for a new one.
  const [editing, setEditing] = useState<ClubSquad | "new" | null>(null);
  const latest = useRef(0);
  const home = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [list, members] = await Promise.all([loadSquads(sb, clubId), loadClubMembers(sb, clubId)]);
      if (token !== latest.current) return;
      setSquads(list);
      setRowers(members.filter((m) => m.isRower));
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the squads. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const names = (squad: ClubSquad) => rowers.filter((r) => squad.memberIds.includes(r.id)).map((r) => r.displayName);

  return (
    <div className="squads" ref={home} tabIndex={-1}>
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          {squads === null && <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>}
        </div>
      )}
      {squads === null && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {squads !== null && (squads.length === 0 ? (
        <p className="cm-empty">No squads yet.</p>
      ) : (
        <ul className="cm-list">
          {squads.map((s) => (
            <li key={s.id}>
              <button type="button" className="cm-row cm-open" onClick={() => setEditing(s)}>
                <span className="cm-who">
                  <span className="cm-name">{s.name}</span>
                  <span className="cm-detail num">{squadSummary(names(s))}</span>
                </span>
                <span className="cm-chevron" aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      ))}
      <p className="cal-note">Rowers can be in more than one squad. Squads are filters, and who a session is for: coaches still see every rower in the club.</p>
      <button type="button" className="cal-pill-button" disabled={squads === null} onClick={() => setEditing("new")}>New squad</button>
      {editing !== null && (
        <SquadEditDialog
          key={editing === "new" ? "new" : editing.id}
          squad={editing === "new" ? null : editing}
          rowers={[...rowers].sort((a, b) => a.displayName.localeCompare(b.displayName, "en-GB", { sensitivity: "base" }))}
          client={client}
          onSaved={async () => {
            await load();
            onChanged?.();
          }}
          onClose={() => {
            setEditing(null);
            // A squad that was deleted leaves no button to take focus back: it falls to the section.
            setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) home.current?.focus(); }, 0);
          }}
        />
      )}
    </div>
  );
}
