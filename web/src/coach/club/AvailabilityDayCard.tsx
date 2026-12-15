import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import { loadAvailabilityDay, setAvailabilityDay } from "../calendar/calendarService";

const DAYS = ["Off", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Club → Season: the day rowers are asked which sessions they can make next week, or Off (decision 131), saved as soon
 * as it's picked. Not there until the database has the setting. */
export function AvailabilityDayCard({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  const [day, setDay] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const loaded = await loadAvailabilityDay(client ?? getSupabase(), clubId);
        if (current) setDay(loaded);
      } catch {
        if (current) setDay(undefined);
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId]);

  if (day === undefined) return null;

  const pick = async (next: number) => {
    const before = day;
    setDay(next);
    setSaving(true);
    setError(null);
    try {
      await setAvailabilityDay(client ?? getSupabase(), next);
    } catch (e) {
      setDay(before);
      setError(`Couldn’t change the day. ${e instanceof Error ? e.message : ""}`.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pe-group">
      <h2 className="pe-heading">Ask rowers about next week</h2>
      <GroupedCard>
        <div className="grouped-row">
          <label className="grouped-row-label" htmlFor="availability-day">Every</label>
          <span className="grouped-row-value">
            <select id="availability-day" className="grouped-input" value={day} disabled={saving} onChange={(e) => void pick(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7, 0].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}
            </select>
          </span>
        </div>
      </GroupedCard>
      <p className="form-notice num">At 18:00, an alert to those who haven’t said which sessions they can make.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
