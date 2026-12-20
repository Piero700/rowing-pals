// Club › Documents (decision 137, draft J): links to the safeguarding policy, safety plan and constitution, and texts
// such as How to pay the club. Everyone opens them; admins add, edit and remove them. Hidden before the migration has run.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { canManageMembers } from "../rules/clubRole";
import { loadMyClubRole } from "./clubService";
import { DocumentDialog, DocumentReader } from "./DocumentDialog";
import { documentDetail, loadDocuments, type ClubDocument } from "./committeeService";
import "../fleet/fleet.css";

export function DocumentsSection({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  const [docs, setDocs] = useState<ClubDocument[] | null | undefined>(undefined);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ClubDocument | "new" | null>(null);
  const [reading, setReading] = useState<ClubDocument | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [list, me] = await Promise.all([loadDocuments(sb, clubId), loadMyClubRole(sb).catch(() => null)]);
      if (token !== latest.current) return;
      setDocs(list);
      setAdmin(me !== null && canManageMembers(me.role));
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the documents. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  if (docs === null) return null;
  return (
    <div className="cl-documents">
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
        </div>
      )}
      {docs === undefined && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {docs !== undefined && (
        <div className="cm-list cl-list">
          {docs.length === 0 && <p className="cm-empty">{admin ? "No documents yet. Add the safeguarding policy, safety plan and how to pay the club." : "No documents yet."}</p>}
          {docs.map((d) => {
            const content = (<><span className="cl-label">{d.title}</span><span className="cl-value cl-faint num">{documentDetail(d)}</span></>);
            if (admin) return <button key={d.id} type="button" className="cl-row" aria-label={`Edit ${d.title}`} onClick={() => setEditing(d)}>{content}</button>;
            if (d.kind === "link" && d.url) return <a key={d.id} className="cl-row" href={d.url} target="_blank" rel="noreferrer">{content}</a>;
            return <button key={d.id} type="button" className="cl-row" onClick={() => setReading(d)}>{content}</button>;
          })}
          {admin && <button type="button" className="cm-card-button" onClick={() => setEditing("new")}>Add a document</button>}
        </div>
      )}
      {admin && docs !== undefined && docs.length > 0 && <p className="cl-note">Rowers open these from their club card.</p>}
      {editing !== null && (
        <DocumentDialog
          key={editing === "new" ? "new" : editing.id}
          doc={editing === "new" ? null : editing}
          client={client}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {reading && <DocumentReader doc={reading} onClose={() => setReading(null)} />}
    </div>
  );
}
