import { useState } from "react";
import { type ClubDocument, loadYourClub, safeUrl } from "./clubService";
import { GoCard } from "./GoCard";
import { GoLink } from "./GoLink";
import { loadMe } from "./goData";
import { LoadFailed, Loading } from "./PageStates";
import { Label, SubPage } from "./SubPage";
import { usePageLoad } from "./usePageLoad";

function Document({ doc }: { doc: ClubDocument }) {
  const [open, setOpen] = useState(false);
  const url = doc.kind === "link" ? safeUrl(doc.url) : null;
  if (doc.kind === "link") {
    return url ? (
      <a className="go-link-row" href={url} target="_blank" rel="noopener noreferrer">
        <span>{doc.title}</span>
        <span className="go-row-value go-brand">Open</span>
      </a>
    ) : (
      <div className="go-link-row"><span>{doc.title}</span></div>
    );
  }
  return (
    <div>
      <button className="go-link-row go-row-plain" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{doc.title}</span>
        <span className="go-row-value go-brand">{open ? "Close" : "Read"}</span>
      </button>
      {open && <p className="go-text go-pre">{doc.body}</p>}
    </div>
  );
}

/** Your club: the welfare and safety officers, the club’s documents, and Report damage. */
export function ClubPage() {
  const { data, failed, reload } = usePageLoad(async (client) => loadYourClub(client, await loadMe(client)));
  const title = "Your club";
  if (failed) return <SubPage title={title}><LoadFailed what="your club" onRetry={() => void reload()} /></SubPage>;
  if (!data) return <SubPage title={title}><Loading /></SubPage>;
  const roles = data.roles ?? [];
  const documents = data.documents ?? [];
  const canReport = (data.fleet ?? []).length > 0;
  return (
    <SubPage title={title}>
      {roles.length === 0 && documents.length === 0 && !canReport && <p className="form-notice">Nothing from your club here yet.</p>}
      {roles.length > 0 && (
        <>
          <Label>Who to talk to</Label>
          <GoCard>
            {roles.map((r) => (
              <div className="go-link-row" key={r.id}>
                <span>{r.title}</span>
                <span className={`go-row-value ${r.person ? "go-sec" : "go-faint"}`}>{r.person ?? "Not named yet"}</span>
              </div>
            ))}
          </GoCard>
        </>
      )}
      {documents.length > 0 && (
        <>
          <Label>Documents</Label>
          <GoCard>{documents.map((d) => <Document key={d.id} doc={d} />)}</GoCard>
        </>
      )}
      {canReport && (
        <>
          <Label>Something broken?</Label>
          <GoCard>
            <GoLink className="go-link-row" to="/report-damage">
              <span>Report damage to a boat</span>
              <span className="go-row-value go-brand">Report</span>
            </GoLink>
          </GoCard>
        </>
      )}
    </SubPage>
  );
}
