// Club › Safety (decision 137, draft J): the water flag, what each category needs before going on the water or racing,
// and incident reports (made from a session page or here; read by the safety officer, admins and whoever wrote them).
// Renders nothing until the migration has run; `useSafetySection` tells the Club page whether to show the card at all.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { dayLabel, time } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { LoadError } from "../shared/LoadError";
import { ReportIncidentDialog } from "./ReportIncidentDialog";
import { CATEGORY_NAMES, RULE_NAMES, type SafetyCategory, type SafetyRule, type SafetyRules } from "./safetyRules";
import {
  loadAccess, loadIncidents, loadNames, loadPracticeTitles, loadSafetyRules, message, saveSafetyRules, type IncidentReport, type SafetyAccess,
} from "./safetyService";
import { WaterFlagControl } from "./WaterFlag";
import "./safety.css";

const CATEGORIES: readonly SafetyCategory[] = ["novice", "senior"];

interface Loaded {
  access: SafetyAccess;
  rules: SafetyRules;
  incidents: IncidentReport[];
  names: Map<string, string>;
  sessions: Map<string, { title: string | null; startsAt: Date }>;
}

/** Whether Club › Safety has anything to show: false while the migration hasn't run. Null while finding out. */
export function useSafetySection(clubId: string, client?: SupabaseClient): boolean | null {
  const [shown, setShown] = useState<boolean | null>(null);
  useEffect(() => {
    let current = true;
    loadAccess(client ?? getSupabase(), clubId).then((a) => current && setShown(a !== null), () => current && setShown(true));
    return () => {
      current = false;
    };
  }, [client, clubId]);
  return shown;
}

export function ClubSafetySection({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [reporting, setReporting] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const [access, rules, incidents] = await Promise.all([loadAccess(db, clubId), loadSafetyRules(db, clubId), loadIncidents(db, clubId)]);
        if (access === null || rules === null || incidents === null) {
          if (current) setHidden(true);
          return;
        }
        const people = [...new Set(incidents.flatMap((i) => (i.reportedBy ? [i.reportedBy] : [])))];
        const practices = [...new Set(incidents.flatMap((i) => (i.practiceId ? [i.practiceId] : [])))];
        const [names, sessions] = await Promise.all([
          people.length > 0 ? loadNames(db, people) : Promise.resolve(new Map<string, string>()),
          practices.length > 0 ? loadPracticeTitles(db, practices) : Promise.resolve(new Map<string, { title: string | null; startsAt: Date }>()),
        ]);
        if (current) setLoaded({ access, rules, incidents, names, sessions });
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);

  if (hidden) return null;
  if (error !== null) return <LoadError what="safety" detail={error} onRetry={() => setTries((n) => n + 1)} />;
  if (!loaded) return <p className="cal-note" aria-busy="true">Loading…</p>;

  const { access, rules, incidents } = loaded;
  const today = now ?? new Date();

  const toggle = async (category: SafetyCategory, key: keyof SafetyRule) => {
    const before = rules[category];
    const next: SafetyRule = { ...before, [key]: !before[key] };
    setLoaded({ ...loaded, rules: { ...rules, [category]: next } });
    setSaving(`${category}:${key}`);
    setSaveError(null);
    try {
      await saveSafetyRules(client ?? getSupabase(), category, next);
      const name = RULE_NAMES.find((r) => r.key === key)?.name ?? "";
      announce(`${CATEGORY_NAMES[category]}: ${name} ${next[key] ? "needed" : "not needed"}.`);
    } catch (e) {
      setLoaded((l) => l && { ...l, rules: { ...l.rules, [category]: before } });
      setSaveError(message(e) || "Couldn’t change it.");
    } finally {
      setSaving(null);
    }
  };

  const ruleRows = (when: "water" | "race") => RULE_NAMES.filter((r) => r.when === when).map((r) => (
    <tr key={r.key}>
      <th scope="row" className="sf-rules-name">{r.name}</th>
      {CATEGORIES.map((c) => (
        <td key={c} className="sf-rules-cell">
          <input type="checkbox" checked={rules[c][r.key]} disabled={!access.canManage || saving !== null}
            aria-label={`${CATEGORY_NAMES[c]}s need: ${r.name}`} onChange={() => void toggle(c, r.key)} />
        </td>
      ))}
    </tr>
  ));

  return (
    <div className="sf-club">
      <h3 className="sf-label">Water flag</h3>
      <WaterFlagControl clubId={clubId} client={client} canManage={access.canManage} />

      <h3 className="sf-label">What rowers need</h3>
      <div className="sf-card">
        <table className="sf-rules">
          <thead>
            <tr><th scope="col"><span className="coach-visually-hidden">Detail</span></th>{CATEGORIES.map((c) => <th key={c} scope="col">{CATEGORY_NAMES[c]}s</th>)}</tr>
          </thead>
          <tbody>
            <tr className="sf-rules-group"><th scope="rowgroup" colSpan={3}>Before going on the water</th></tr>
            {ruleRows("water")}
            <tr className="sf-rules-group"><th scope="rowgroup" colSpan={3}>Before racing</th></tr>
            {ruleRows("race")}
          </tbody>
        </table>
      </div>
      <p className="sf-faint sf-small">Rowers missing one are in Rowers › Missing safety details. A rower with no category counts as a novice.</p>
      {saveError && <p className="cal-error" role="alert">{saveError}</p>}

      <h3 className="sf-label">Incident reports <span className="sf-faint num">{incidents.length}</span></h3>
      <div className="sf-card">
        {incidents.length === 0 && <div className="sf-row sf-faint">No incidents reported.</div>}
        {incidents.map((i) => {
          const session = i.practiceId ? loaded.sessions.get(i.practiceId) : undefined;
          const expanded = open === i.id;
          return (
            <div key={i.id} className="sf-incident">
              <div className="sf-row">
                <span className="num">{`${dayLabel(i.happenedAt)} ${time(i.happenedAt)}`}</span>
                {i.practiceId && session && <Link className="sf-link" to={links.session(i.practiceId)}>{session.title ?? "Session"}</Link>}
                <span className="sf-row-value">
                  <span className="sf-faint">{i.reportedBy ? `by ${loaded.names.get(i.reportedBy) || "someone"}` : ""}</span>
                  <button type="button" className="sf-link-button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : i.id)}>{expanded ? "Hide" : "Read"}</button>
                </span>
              </div>
              <p className={expanded ? "sf-incident-text" : "sf-incident-text sf-clamp"}>{i.what}</p>
            </div>
          );
        })}
        {access.canManage && (
          <div className="sf-row"><button type="button" className="sf-link-button" onClick={() => setReporting(true)}>Report an incident</button></div>
        )}
      </div>
      <p className="sf-faint sf-small">Only the safety officer, the club’s admins and whoever reported one can read it.</p>
      {reporting && (
        <ReportIncidentDialog practiceId={null} when={today} now={today} client={client} onReported={() => setTries((n) => n + 1)} onClose={() => setReporting(false)} />
      )}
    </div>
  );
}
