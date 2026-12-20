// The Rowers table's safety parts (decision 137, draft G): the Missing safety details filter, Remind the N and
// Record a swim test… under the table.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { RecordTestDialog, type RecordPerson } from "./RecordTestDialog";
import { remindSafetyLink, type Missing } from "./safetyRules";
import "./safety.css";

/** "Missing safety details · 5": on, it shows only who can't go on the water (or race) yet; × clears it. */
export function MissingSafetyChip({ on, count, onChange }: { on: boolean; count: number; onChange: (on: boolean) => void }) {
  return (
    <div className="cf-chip-wrap">
      <div className={on ? "cf-chip cf-chip-set" : "cf-chip"}>
        <button type="button" className="cf-chip-button" aria-pressed={on} onClick={() => onChange(!on)}>
          <span className="cf-chip-text num">{`Missing safety details · ${count}`}</span>
        </button>
        {on && (
          <button type="button" className="cf-chip-clear" aria-label="Clear missing safety details" onClick={() => onChange(false)}>
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
    </div>
  );
}

export interface RosterSafetyActionsProps {
  /** Who the filter shows, for Remind: only while the filter is on. */
  missing: readonly { firstName: string; missing: Missing }[] | null;
  /** Everyone in the table, for Record a swim test…. */
  people: readonly RecordPerson[];
  /** Ticked in the table: ticked again in the dialog. */
  ticked: readonly string[];
  canManage: boolean;
  today: Date;
  client?: SupabaseClient;
  onRecorded: () => void;
}

export function RosterSafetyActions({ missing, people, ticked, canManage, today, client, onRecorded }: RosterSafetyActionsProps) {
  const [recording, setRecording] = useState(false);
  if (!canManage && (missing === null || missing.length === 0)) return null;
  return (
    <>
      <div className="sf-actions">
        {missing !== null && missing.length > 0 && (
          <a className="cal-head-button num" href={remindSafetyLink(missing)} target="_blank" rel="noopener noreferrer">{`Remind the ${missing.length}`}</a>
        )}
        {canManage && <button type="button" className="cal-head-button" onClick={() => setRecording(true)}>Record a swim test…</button>}
      </div>
      <p className="sf-faint sf-small">
        Record a swim test ticks a whole group at once, e.g. everyone at Tuesday’s pool session. Which details each category needs before the water or a race
        is set in Club › Safety. “Not needed yet” means this rower doesn’t need it yet.
      </p>
      {recording && (
        <RecordTestDialog people={people} picked={ticked} today={today} client={client} onRecorded={onRecorded} onClose={() => setRecording(false)} />
      )}
    </>
  );
}
