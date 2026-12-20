// A rower's Safety tab (decision 137, draft H): what they need before the water and before racing, what they owe (admins),
// their emergency contact, their medical notes (only when the database gives them: the rower, coaches and the safety
// officer) and whether they can drive.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type ReactNode } from "react";
import { getSupabase } from "../../lib/supabase";
import { dayLabel, dayText } from "../rules/calendarRules";
import { LoadError } from "../shared/LoadError";
import { RecordTestDialog } from "./RecordTestDialog";
import {
  brStatus, categoryOf, emptyDetails, hasContact, missingOf, remindSafetyLink, rowerFeeStatus, testStatus, type RowerFee, type SafetyDetails,
  type SafetyTest, type StatusText,
} from "./safetyRules";
import { loadRowerFees, loadSafetyDetails, message, setLaunchDriverAllowed } from "./safetyService";
import type { ClubSafety } from "./useClubSafety";
import "./safety.css";

export interface RowerSafetyTabProps {
  rowerId: string;
  rowerName: string;
  /** Their profile's category ("novice", "senior"; none counts as novice). */
  category: string | null;
  /** "Novice men", for the Record dialog. */
  group?: string;
  safety: ClubSafety;
  today: Date;
  client?: SupabaseClient;
  /** Something was recorded: the table reads again. */
  onChanged: () => void;
}

function Status({ s }: { s: StatusText }) {
  return <span className={`sf-tone-${s.tone} num`}>{s.text}</span>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sf-row">
      <span className="sf-row-label">{label}</span>
      <span className="sf-row-value">{children}</span>
    </div>
  );
}

export function RowerSafetyTab({ rowerId, rowerName, category, group, safety, today, client, onChanged }: RowerSafetyTabProps) {
  const [details, setDetails] = useState<SafetyDetails | null>(null);
  const [fees, setFees] = useState<RowerFee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [recording, setRecording] = useState<SafetyTest | null>(null);
  const [savingLaunch, setSavingLaunch] = useState(false);
  const { isAdmin, canManage } = safety.access;

  useEffect(() => {
    let current = true;
    setError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const [one, owed] = await Promise.all([
          loadSafetyDetails(db, [rowerId], true),
          isAdmin ? loadRowerFees(db, rowerId) : Promise.resolve(null),
        ]);
        if (!current) return;
        setDetails(one?.get(rowerId) ?? emptyDetails(rowerId));
        setFees(owed);
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, rowerId, isAdmin, tries]);

  if (error !== null) return <LoadError what="their safety details" detail={error} onRetry={() => setTries((n) => n + 1)} />;
  if (details === null) return <p className="cal-note" aria-busy="true">Loading…</p>;

  const rule = safety.rules[categoryOf(category)];
  const missing = missingOf(details, rule);
  const first = rowerName.split(" ")[0] || rowerName;
  const todayText = dayText(today);
  const contact = hasContact(details);

  const toggleLaunch = async () => {
    setSavingLaunch(true);
    setSaveError(null);
    try {
      await setLaunchDriverAllowed(client ?? getSupabase(), rowerId, !details.launchDriver);
      setDetails({ ...details, launchDriver: !details.launchDriver });
      onChanged();
    } catch (e) {
      setSaveError(message(e) || "Couldn’t change it.");
    } finally {
      setSavingLaunch(false);
    }
  };

  const testRow = (test: SafetyTest, label: string, on: string | null, needed: boolean) => (
    <Row label={label}>
      <Status s={testStatus(on, needed, true)} />
      {canManage && (
        <button type="button" className="sf-link-button" aria-label={`${on ? "Change" : "Record"} ${first}’s ${label.toLowerCase()}`} onClick={() => setRecording(test)}>
          {on ? "Change" : "Record"}
        </button>
      )}
    </Row>
  );

  return (
    <div className="sf-tab">
      <div className="sf-col">
        <h3 className="sf-label">Before going on the water</h3>
        <div className="sf-card">
          {testRow("swim", "Swim test", details.swimTestOn, rule.needsSwimTest)}
          {testRow("capsize", "Capsize drill", details.capsizeDrillOn, rule.needsCapsizeDrill)}
          <Row label="Emergency contact">
            <Status s={contact ? { text: "Added", tone: "ok" } : rule.needsContact ? { text: "Not added", tone: "warn" } : { text: "Not needed yet", tone: "faint" }} />
          </Row>
        </div>
        <h3 className="sf-label">Before racing</h3>
        <div className="sf-card">
          <Row label="British Rowing number"><Status s={brStatus(details.brNumber, rule.needsBrToRace)} /></Row>
        </div>
        {isAdmin && fees !== null && (
          <>
            <h3 className="sf-label">Owes</h3>
            <div className="sf-card">
              {fees.length === 0 ? <div className="sf-row sf-faint">No fees</div> : fees.map((f) => (
                <Row key={f.feeId} label={f.title}><Status s={rowerFeeStatus(f, todayText)} /></Row>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="sf-col">
        <h3 className="sf-label">Emergency contact</h3>
        <div className="sf-card">
          {contact ? (
            <>
              <Row label={details.emergencyName ?? ""}><span className="sf-tone-plain">{details.emergencyRelation ?? ""}</span></Row>
              <Row label="Phone"><a className="sf-link num" href={`tel:${(details.emergencyPhone ?? "").replace(/[^\d+]/g, "")}`}>{details.emergencyPhone}</a></Row>
            </>
          ) : (
            <>
              <div className={`sf-row ${rule.needsContact ? "sf-tone-warn" : "sf-faint"}`}>{`${first} hasn’t added one yet`}</div>
              <div className="sf-row">
                <a className="cal-head-button" href={remindSafetyLink([{ firstName: first, missing: { ...missing, contact: true } }])} target="_blank" rel="noopener noreferrer">
                  {`Remind ${first}`}
                </a>
              </div>
            </>
          )}
        </div>
        {details.medicalNotes !== null && (
          <>
            <h3 className="sf-label">Medical notes</h3>
            <div className="sf-card">
              <div className="sf-row sf-notes">{details.medicalNotes}</div>
              <div className="sf-row sf-faint sf-small num">
                {`Written by ${first}${details.medicalUpdatedAt ? `, ${dayLabel(details.medicalUpdatedAt)}` : ""} · Only coaches and the safety officer see this`}
              </div>
            </div>
          </>
        )}
        <h3 className="sf-label">Can drive</h3>
        <div className="sf-card">
          <Row label="Launch">
            {canManage ? (
              <label className="sf-switch">
                <input type="checkbox" checked={details.launchDriver} disabled={savingLaunch} onChange={() => void toggleLaunch()} aria-label={`${first} can drive the launch`} />
                <span>{details.launchDriver ? "Yes" : "No"}</span>
              </label>
            ) : <span className="sf-faint">{details.launchDriver ? "Yes" : "No"}</span>}
          </Row>
          <Row label="Car to races"><span className={details.carDriver ? "sf-tone-plain" : "sf-faint"}>{details.carDriver ? "Yes" : "No"}</span></Row>
        </div>
        {saveError && <p className="cal-error" role="alert">{saveError}</p>}
      </div>
      {recording && (
        <RecordTestDialog
          people={[{ id: rowerId, name: rowerName, group }]} picked={[rowerId]} test={recording} today={today} client={client}
          canClear={(recording === "swim" ? details.swimTestOn : details.capsizeDrillOn) !== null}
          onRecorded={() => {
            setTries((n) => n + 1);
            onChanged();
          }}
          onClose={() => setRecording(null)}
        />
      )}
    </div>
  );
}
