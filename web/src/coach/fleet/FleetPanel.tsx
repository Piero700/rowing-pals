// The panel beside the fleet table (decision 137). A boat or oars with damage reported shows the report: who reported
// it and when, their photo, what's wrong, the outings it's crewed for, and Out of action / Fixed. Anything else shows
// what it is, its condition and where it's crewed next, with Edit.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { dayLabel } from "../rules/calendarRules";
import { conditionText, reportedLine, shortWhat, useText } from "./fleetRules";
import { damagePhotoUrl, resolveDamage } from "./fleetService";
import type { DamageReport, FleetData, FleetItem, FleetUse } from "./fleetService";
import "./fleet.css";

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong.");

function Photo({ path, who, client }: { path: string; who: string; client?: SupabaseClient }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setUrl(undefined);
    void damagePhotoUrl(client ?? getSupabase(), path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [client, path]);
  const owner = who === "a former member" ? "The" : `${who.split(" ")[0]}’s`;
  return (
    <div className="fl-photo">
      {url ? <img src={url} alt={`${owner} photo of the damage`} /> : <span>{url === null ? "The photo couldn’t be loaded." : `${owner} photo`}</span>}
    </div>
  );
}

function CrewedFor({ uses }: { uses: readonly FleetUse[] }) {
  if (uses.length === 0) {
    return <ul className="fl-rows"><li>In a crew for<span className="fl-value fl-faint">No outings coming up</span></li></ul>;
  }
  return (
    <ul className="fl-rows">
      {uses.map((u) => (
        <li key={u.boatId}>{u === uses[0] ? "In a crew for" : ""}<span className="fl-value fl-tone-warn num">{useText(u)}</span></li>
      ))}
    </ul>
  );
}

export function FleetPanel({ item, fleet, client, onEdit, onChanged }: {
  item: FleetItem;
  fleet: FleetData;
  client?: SupabaseClient;
  onEdit: () => void;
  /** A report was fixed or the boat put out of action: the fleet reads again. */
  onChanged: () => void;
}) {
  const reports = fleet.openReports.filter((r) => r.itemId === item.id);
  const [shown, setShown] = useState<string | null>(null);
  const report: DamageReport | undefined = reports.find((r) => r.id === shown) ?? reports[0];
  const uses = fleet.uses.filter((u) => u.itemId === item.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolve(resolution: "fixed" | "out") {
    if (!report) return;
    setBusy(true);
    setError(null);
    try {
      await resolveDamage(client ?? getSupabase(), report.id, resolution);
      onChanged();
    } catch (e) {
      setError(`Couldn’t save that. ${message(e)}`);
    } finally {
      setBusy(false);
    }
  }

  if (report) {
    const who = (report.reportedBy && fleet.names.get(report.reportedBy)) || "a former member";
    const short = shortWhat(report.what);
    const isOut = report.resolution === "out" || item.condition === "out";
    const next = uses[0];
    return (
      <aside className="fl-panel" aria-label={`Damage report: ${item.name}`}>
        <p className="fl-kicker">{reports.length > 1 ? `Damage report · ${reports.indexOf(report) + 1} of ${reports.length}` : "Damage report"}</p>
        <h2>{`${item.name} · ${short}`}</h2>
        <p className="fl-meta num">{reportedLine(report, fleet.names, fleet.practiceTitles)}</p>
        {report.photoPath && <Photo path={report.photoPath} who={who} client={client} />}
        {report.what.trim() !== short && <p className="fl-what">{report.what}</p>}
        {item.kind === "boat" && <CrewedFor uses={uses} />}
        {isOut && <p className="fl-flag-line">{`Out of action since ${dayLabel(item.outSince ?? report.createdAt)}. It stays out until it’s fixed.`}</p>}
        <div className="fl-actions">
          {!isOut && <button type="button" className="fl-button fl-button-danger" disabled={busy} onClick={() => void resolve("out")}>Out of action</button>}
          <button type="button" className="fl-button" disabled={busy} onClick={() => void resolve("fixed")}>Fixed</button>
          <button type="button" className="cal-head-button" disabled={busy} onClick={onEdit}>Edit</button>
        </div>
        {error && <p className="cal-error" role="alert">{error}</p>}
        {!isOut && item.kind === "boat" && (
          <p className="fl-hint">
            {next
              ? `Out of action tells ${next.startsAt.toLocaleDateString("en-GB", { weekday: "long" })}’s coach straight away, so they can move the crew to another boat.`
              : "Out of action stops anyone crewing it until it’s fixed."}
          </p>
        )}
        {reports.length > 1 && (
          <>
            <p className="fl-kicker">Also reported</p>
            <ul className="fl-also">
              {reports.filter((r) => r !== report).map((r) => (
                <li key={r.id}><button type="button" onClick={() => setShown(r.id)}>{`${shortWhat(r.what)} · ${dayLabel(r.createdAt)}`}</button></li>
              ))}
            </ul>
          </>
        )}
      </aside>
    );
  }

  const condition = conditionText(item);
  return (
    <aside className="fl-panel" aria-label={item.name}>
      <p className="fl-kicker">{item.kind === "boat" ? "Boat" : "Oars"}</p>
      <h2>{item.name}</h2>
      <ul className="fl-rows num">
        <li>Type<span className="fl-value">{item.boatType ?? "–"}</span></li>
        <li>Make<span className="fl-value">{item.make ?? "–"}</span></li>
        {item.kind === "boat" && <li>Crew weight<span className="fl-value">{item.crewWeight ?? "–"}</span></li>}
        <li>Condition<span className={`fl-value fl-tone-${condition.tone}`}>{condition.text}</span></li>
      </ul>
      {item.kind === "boat" && <CrewedFor uses={uses} />}
      <div className="fl-actions">
        <button type="button" className="fl-button" onClick={onEdit}>Edit</button>
      </div>
    </aside>
  );
}
