// Club › Committee (decision 137, draft J): who's president, treasurer, captains, welfare and safety officer. Roles shown
// to rowers carry a tag; admins add, edit and remove roles, everyone else reads them. Hidden before the migration has run.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { canManageMembers } from "../rules/clubRole";
import { loadClubMembers, loadMyClubRole, type ClubPerson } from "./clubService";
import { CommitteeRoleDialog } from "./CommitteeRoleDialog";
import { DUTY_LABELS, loadCommittee, personText, type CommitteeRole } from "./committeeService";
import "../fleet/fleet.css";

const byName = (a: ClubPerson, b: ClubPerson) => a.displayName.localeCompare(b.displayName, "en-GB", { sensitivity: "base" });

export function CommitteeSection({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  const [roles, setRoles] = useState<CommitteeRole[] | null | undefined>(undefined);
  const [people, setPeople] = useState<ClubPerson[]>([]);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<CommitteeRole | "new" | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [list, members, me] = await Promise.all([
        loadCommittee(sb, clubId), loadClubMembers(sb, clubId), loadMyClubRole(sb).catch(() => null),
      ]);
      if (token !== latest.current) return;
      setRoles(list);
      setPeople([...members].sort(byName));
      setAdmin(me !== null && canManageMembers(me.role));
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the committee. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  if (roles === null) return null;
  const byId = new Map(people.map((p) => [p.id, p]));
  return (
    <div className="cl-committee">
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
        </div>
      )}
      {roles === undefined && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {roles !== undefined && (
        <div className="cm-list cl-list">
          {roles.length === 0 && <p className="cm-empty">{admin ? "No roles yet. Add the president, treasurer, captains and the welfare and safety officers." : "No roles yet."}</p>}
          {roles.map((r) => {
            const content = (
              <>
                <span className="cl-label">{r.title}</span>
                <span className="cl-value">
                  {personText(r.userId, byId)}
                  {r.duty && r.title.trim().toLowerCase() !== DUTY_LABELS[r.duty].toLowerCase() && <span className="cl-tag">{DUTY_LABELS[r.duty]}</span>}
                  {r.shownToRowers && <span className="cl-tag cl-tag-brand">Shown to rowers</span>}
                </span>
              </>
            );
            return admin ? (
              <button key={r.id} type="button" className="cl-row" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r)}>{content}</button>
            ) : (
              <div key={r.id} className="cl-row">{content}</div>
            );
          })}
          {admin && <button type="button" className="cm-card-button" onClick={() => setEditing("new")}>Add a role</button>}
        </div>
      )}
      {editing !== null && (
        <CommitteeRoleDialog
          key={editing === "new" ? "new" : editing.id}
          role={editing === "new" ? null : editing}
          people={people}
          client={client}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
