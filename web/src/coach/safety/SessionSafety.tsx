// Safety on a session's page (decision 137): on an outing the water flag and who drives the launch (someone ticked as a
// launch driver); on any session Report an incident. Hidden for anyone who can't manage safety, and while the migration
// hasn't run.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { dayLabel } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { ReportIncidentDialog } from "./ReportIncidentDialog";
import { loadAccess, loadLaunchDrivers, loadNames, loadSafetyDetails, message, setLaunchDriver } from "./safetyService";
import { WaterFlagBadge } from "./WaterFlag";
import "./safety.css";

export interface SessionSafetyProps {
  practiceId: string;
  clubId: string;
  title: string;
  startsAt: Date;
  /** An outing: the water flag and a launch driver. */
  isOuting: boolean;
  cancelled?: boolean;
  now: Date;
  client?: SupabaseClient;
}

interface Loaded {
  canManage: boolean;
  driverId: string | null;
  /** Everyone who may drive the launch, and whoever drives this one, by name. */
  drivers: { id: string; name: string }[];
}

/** The launch driver and Report an incident, as a bar under the session's header. */
export function SessionSafety({ practiceId, clubId, title, startsAt, isOuting, cancelled = false, now, client }: SessionSafetyProps) {
  const id = useId();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const db = client ?? getSupabase();
        const access = await loadAccess(db, clubId);
        if (access === null || !access.canManage) {
          if (current) setHidden(true);
          return;
        }
        if (!isOuting) {
          if (current) setLoaded({ canManage: true, driverId: null, drivers: [] });
          return;
        }
        const [drivers, details] = await Promise.all([loadLaunchDrivers(db, [practiceId]), loadSafetyDetails(db, null)]);
        if (drivers === null || details === null) {
          if (current) setHidden(true);
          return;
        }
        const driverId = drivers.get(practiceId) ?? null;
        const ids = [...new Set([...[...details.values()].filter((d) => d.launchDriver).map((d) => d.userId), ...(driverId ? [driverId] : [])])];
        const names = ids.length > 0 ? await loadNames(db, ids) : new Map<string, string>();
        if (!current) return;
        setLoaded({
          canManage: true, driverId,
          drivers: ids.map((x) => ({ id: x, name: names.get(x) || "Someone" })).sort((a, b) => a.name.localeCompare(b.name)),
        });
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, practiceId, isOuting]);

  if (hidden) return null;
  if (error !== null) return <p className="cal-error" role="alert">{`Couldn’t load the launch driver. ${error}`.trim()}</p>;
  if (!loaded) return null;

  const pick = async (next: string | null) => {
    const before = loaded.driverId;
    setLoaded({ ...loaded, driverId: next });
    setSaving(true);
    setError(null);
    try {
      await setLaunchDriver(client ?? getSupabase(), practiceId, next);
      const name = loaded.drivers.find((d) => d.id === next)?.name;
      announce(name ? `${name} drives the launch.` : "No launch driver yet.");
    } catch (e) {
      setLoaded((l) => l && { ...l, driverId: before });
      setError(message(e) || "Couldn’t change the launch driver.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sf-session">
      {isOuting && <WaterFlagBadge clubId={clubId} client={client} />}
      {isOuting && (
        <label className="sf-field" htmlFor={`${id}-driver`}>
          <span className="sf-field-label">Launch driver</span>
          {loaded.drivers.length === 0 ? (
            <span className="sf-faint">Nobody can drive the launch yet: tick Launch on a rower’s Safety tab.</span>
          ) : (
            <select id={`${id}-driver`} className={`sf-input${loaded.driverId === null ? " sf-tone-warn" : ""}`} value={loaded.driverId ?? ""}
              disabled={saving || cancelled} onChange={(e) => void pick(e.target.value || null)}>
              <option value="">No launch driver yet</option>
              {loaded.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          )}
        </label>
      )}
      <button type="button" className="cal-head-button sf-push" onClick={() => setReporting(true)}>Report an incident</button>
      {reporting && (
        <ReportIncidentDialog practiceId={practiceId} about={`${title}, ${dayLabel(startsAt)}`} when={startsAt} now={now} client={client}
          onReported={() => undefined} onClose={() => setReporting(false)} />
      )}
    </div>
  );
}
