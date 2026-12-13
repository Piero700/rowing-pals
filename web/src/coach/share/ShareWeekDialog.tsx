import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { addDays, weekStart } from "../rules/calendarRules";
import { dateRangeText, link, weekRows, type ShareAudience } from "../rules/shareCardRules";
import { canCopyPicture, canShareFiles, sharePicture, svgToPng, weekFilename, type HowToShare } from "./sharePicture";
import { card } from "./shareCardTokens";
import { loadShareWeeks, type ShareWeekData } from "./shareWeekData";
import { ShareWeekCard } from "./ShareWeekCard";

type Which = "this" | "next";

/** "Share week" (ShareWeekSheet; decision 110), over the Calendar: a preview of the picture, which week and who for,
 * then Share (the browser's share sheet, where it takes files), Copy picture and Download picture. */
export function ShareWeekDialog({ clubId, clubName, client, now, onClose }: { clubId: string; clubName: string | null; client?: SupabaseClient; now?: Date; onClose: () => void }) {
  const heading = useId();
  const [data, setData] = useState<ShareWeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [which, setWhich] = useState<Which>("this");
  const [squad, setSquad] = useState("");
  const svg = useRef<SVGSVGElement>(null);
  const [png, setPng] = useState<Blob | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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

  // The PNG is made as soon as the picture changes, so Share can be called straight from a tap.
  useEffect(() => {
    setPng(null);
    if (!picture || !svg.current) return;
    let current = true;
    svgToPng(svg.current, card.scale).then(
      (blob) => current && setPng(blob),
      (e) => current && setNotice({ text: e instanceof Error ? e.message : "The picture couldn’t be made.", error: true }),
    );
    return () => {
      current = false;
    };
  }, [picture]);

  const filename = picture ? weekFilename(picture.range.start) : undefined;
  const run = async (how: HowToShare) => {
    if (!png) return;
    setBusy(true);
    setNotice(null);
    try {
      await sharePicture(png, link, how, filename);
      if (how === "copy") setNotice({ text: "Picture copied.", error: false });
    } catch (e) {
      // Closing the share sheet is a way out, not a failure.
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setNotice({ text: `Couldn’t ${how === "copy" ? "copy" : how === "share" ? "share" : "download"} it. ${e instanceof Error ? e.message : ""}`.trim(), error: true });
      }
    } finally {
      setBusy(false);
    }
  };

  const canShare = canShareFiles(filename);
  const canCopy = canCopyPicture();
  return (
    <div className="pe-scrim">
      <div className="pe-dialog share-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="share-head">
          <h2 id={heading}>Share week</h2>
          <button type="button" className="cal-text-button" onClick={onClose}>Close</button>
        </div>
        {error && (
          <div className="cal-error-row">
            <p className="cal-error" role="alert">{error}</p>
            <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
          </div>
        )}
        {!data && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
        {data && picture && (
          <>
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
            <div className="share-preview">
              <ShareWeekCard ref={svg} heading={picture.heading} subheading={picture.subheading} rows={picture.rows} />
            </div>
            <div className="share-buttons">
              {canShare && <button type="button" className="share-primary" disabled={!png || busy} onClick={() => run("share")}>Share</button>}
              {canCopy && <button type="button" className="pe-dialog-button" disabled={!png || busy} onClick={() => run("copy")}>Copy picture</button>}
              <button type="button" className="pe-dialog-button" disabled={!png || busy} onClick={() => run("download")}>Download picture</button>
            </div>
          </>
        )}
        {notice && <p className={notice.error ? "cal-error" : "cal-note"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      </div>
    </div>
  );
}
