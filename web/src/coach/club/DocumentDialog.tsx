// Add a document, edit one, or read a text one (decision 137): a link (https://…) to the safeguarding policy, safety
// plan or constitution, or a text the club writes, such as How to pay the club. Only admins change them.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { useDialog } from "../shared/useDialog";
import { deleteClubDocument, saveClubDocument } from "./committeeService";
import type { ClubDocument, DocumentDraft, DocumentKind } from "./committeeService";
import "../fleet/fleet.css";
import { radioKeys, radioTabIndex } from "../shared/radioKeys";

const KINDS: { id: DocumentKind; label: string }[] = [{ id: "link", label: "Link" }, { id: "text", label: "Text" }];
const BODY_MAX = 10000;
const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** What stops it being saved, in words; null when it can be. */
export function documentProblem(d: DocumentDraft): string | null {
  if (d.title.trim() === "") return "Give it a title.";
  if (d.kind === "link" && !/^https?:\/\/\S+$/i.test(d.url.trim())) return "Enter a link starting https://";
  if (d.kind === "text" && d.body.trim() === "") return "Write the text.";
  return null;
}

/** A text document, for someone who can't change it. */
export function DocumentReader({ doc, onClose }: { doc: ClubDocument; onClose: () => void }) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  useDialog(root, onClose);
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <span />
          <h2 id={heading}>{doc.title}</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" onClick={onClose}>Done</button>
        </div>
        <p className="cl-doc-body">{doc.body}</p>
      </div>
    </div>
  );
}

export function DocumentDialog({ doc, client, onSaved, onClose }: {
  /** Null to add one. */
  doc: ClubDocument | null;
  client?: SupabaseClient;
  onSaved: () => void;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<DocumentDraft>({ title: doc?.title ?? "", kind: doc?.kind ?? "link", url: doc?.url ?? "", body: doc?.body ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  useDialog(root, onClose, { busy, active: !asking, initial: titleField });
  const set = <K extends keyof DocumentDraft>(key: K, value: DocumentDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const problem = documentProblem(draft);

  async function run(work: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      onSaved();
    } catch (e) {
      setError(message(e, fallback));
      setBusy(false);
    }
  }

  function save() {
    if (problem) {
      setError(problem);
      return;
    }
    void run(() => saveClubDocument(client ?? getSupabase(), doc?.id ?? null, draft), "Couldn’t save the document.");
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>{doc ? "Edit document" : "Add a document"}</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy || draft.title.trim() === ""} onClick={save}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        <fieldset className="pe-fieldset" disabled={busy}>
          <div className="cm-card">
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`${heading}-title`}>Title</label>
              <span className="grouped-row-value">
                <input ref={titleField} id={`${heading}-title`} className="grouped-input" maxLength={80} autoComplete="off" placeholder="For example, Safeguarding policy"
                  value={draft.title} onChange={(e) => set("title", e.target.value)} />
              </span>
            </div>
          </div>
          <div className="pe-segments" role="radiogroup" aria-label="Link or text" onKeyDown={radioKeys}>
            {KINDS.map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={draft.kind === k.id} tabIndex={radioTabIndex(draft.kind === k.id)} className="pe-segment" onClick={() => set("kind", k.id)}>{k.label}</button>
            ))}
          </div>
          {draft.kind === "link" ? (
            <>
              <div className="cm-card">
                <div className="grouped-row">
                  <label className="grouped-row-label" htmlFor={`${heading}-url`}>Link</label>
                  <span className="grouped-row-value">
                    <input id={`${heading}-url`} className="grouped-input" type="url" maxLength={1000} autoComplete="off" placeholder="https://"
                      value={draft.url} onChange={(e) => set("url", e.target.value)} />
                  </span>
                </div>
              </div>
              <p className="cl-note">A page or a PDF anyone in the club can open: the safeguarding policy, safety plan or constitution.</p>
              {doc?.url && <a className="cm-link" href={doc.url} target="_blank" rel="noreferrer">Open the link ↗</a>}
            </>
          ) : (
            <>
              <label className="coach-visually-hidden" htmlFor={`${heading}-body`}>Text</label>
              <textarea id={`${heading}-body`} className="cl-textarea" maxLength={BODY_MAX} placeholder="For example, how to pay the club."
                value={draft.body} onChange={(e) => set("body", e.target.value)} />
              <p className="cl-note num">{`${draft.body.length.toLocaleString("en-GB")} of ${BODY_MAX.toLocaleString("en-GB")} characters`}</p>
            </>
          )}
          {error && <p className="cal-error" role="alert">{error}</p>}
          {doc && (
            <button type="button" className="pe-dialog-button pe-dialog-button-destructive cm-remove" onClick={() => setAsking(true)}>Remove document</button>
          )}
        </fieldset>
      </div>
      {asking && doc && (
        <SeriesChoice
          title={`Remove ${doc.title}?`}
          message="Rowers can no longer open it from the club."
          choices={[{ label: "Remove", destructive: true, onChoose: () => { setAsking(false); void run(() => deleteClubDocument(client ?? getSupabase(), doc.id), "Couldn’t remove the document."); } }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)}
        />
      )}
    </div>
  );
}
