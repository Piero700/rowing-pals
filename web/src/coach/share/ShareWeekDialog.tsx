import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { addDays, weekStart } from "../rules/calendarRules";
import { dateRangeText, weekRows, type ShareAudience } from "../rules/shareCardRules";
import { weekFilename } from "./sharePicture";
import { loadShareWeeks, type ShareWeekData } from "./shareWeekData";
import { SharePictureDialog } from "./SharePictureDialog";

type Which = "this" | "next";

/** "Share week" (ShareWeekSheet; decision 110), over the Calendar: a preview of the picture, which week and who for,
 * then Share (the browser's share sheet, where it takes files), Copy picture and Download picture. */
export function ShareWeekDialog({ clubId, clubName, client, now, onClose }: { clubId: string; clubName: string | null; client?: SupabaseClient; now?: Date; onClose: () => void }) {
  const [data, setData] = useState<ShareWeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [which, setWhich] = useState<Which>("this");
  const [squad, setSquad] = useState("");

  useEffect(() => {
    let current = true;
    setData(null);
    setError(null);
    (async () => {
      try {
        const loaded = await loadShareWeeks(client ?? getSupabase(), clubId, now ?? new Date());
        if (current) setData(loaded);
      } catch (e) {
        if (current) setError(`Couldn’t load it. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, now, tries]);

  const picture = useMemo(() => {
    if (!data) return null;
    const start = which === "this" ? data.thisWeek : addDays(data.thisWeek, 7);
    const range = { start, end: addDays(start, 7) };
    // A squad that is no longer there is the whole club, as on the iPhone.
    const chosen = data.squads.find((s) => s.id === squad) ?? null;
    const audience: ShareAudience = chosen ? { kind: "squad", id: chosen.id } : { kind: "club" };
    const who = chosen?.name ?? clubName ?? "Your club";
    return {
      range,
      heading: which === "this" ? "This week" : "Next week",
      subheading: `${who} · ${dateRangeText(range)}`,
      rows: weekRows({ practices: data.practices, workouts: data.workouts, water: data.water, events: data.events, audience, range }),
    };
  }, [data, which, squad, clubName]);

  const filename = picture ? weekFilename(picture.range.start) : "rowing-pals-week.png";
  const before = (
    <>
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {!data && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {data && (
        <div className="share-options">
          <label className="share-option">
            <span>Which week</span>
            <select className="share-select" value={which} onChange={(e) => setWhich(e.target.value as Which)}>
              <option value="this">This week</option>
              <option value="next">Next week</option>
            </select>
          </label>
          <label className="share-option">
            <span>Who for</span>
            <select className="share-select" value={squad} onChange={(e) => setSquad(e.target.value)}>
              <option value="">Whole club</option>
              {data.squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
      )}
    </>
  );
  return <SharePictureDialog title="Share week" picture={picture} filename={filename} before={before} onClose={onClose} />;
}
