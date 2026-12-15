import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { CalIcon } from "../calendar/CalIcons";
import { isLive, listLine, type Announcement } from "../rules/announcementRules";
import { SplitView } from "../shell/SplitView";
import { useWide } from "../shell/useWide";
import { clickOrTap } from "../shared/display";
import { useVersion } from "../version/VersionContext";
import { AnnouncementEditor } from "./AnnouncementEditor";
import { loadAnnouncements, loadAuthorNames } from "./announcementService";
import { useNow } from "./useNow";

const FORTNIGHT_MS = 14 * 24 * 60 * 60 * 1000;
const message = (e: unknown) => (e instanceof Error ? e.message : "");
const LIST = "/announcements";

/** Announcements (CoachAnnouncements; decision 75): the ones on rowers' Feeds now and those that came off in the last two
 * weeks, with + New announcement. A laptop shows the editor beside the list; a narrow window opens it over the list with
 * Back. `/announcements/new` and `/announcements/<id>` pick what is open; the page reads the address and passes the id
 * down. */
export function AnnouncementsPage({ clubId, client, now: fixedNow }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const navigate = useNavigate();
  const open = (useParams()["*"] ?? "").split("/")[0];
  const openId = open === "" ? null : decodeURIComponent(open);
  const now = useNow(fixedNow);
  const wide = useWide();
  const isNewVersion = useVersion().version === "new";

  const [rows, setRows] = useState<Announcement[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  // Only the latest load applies: a slower answer from an earlier try is dropped.
  useEffect(() => {
    let current = true;
    setError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const found = await loadAnnouncements(db, clubId, new Date(Date.now() - FORTNIGHT_MS));
        // Authors' names are extra: without them the lines still read.
        const authors = await loadAuthorNames(db, found.flatMap((a) => (a.createdBy ? [a.createdBy] : []))).catch(() => ({} as Record<string, string>));
        if (!current) return;
        setRows(found);
        setNames(authors);
      } catch (e) {
        if (current) {
          setRows(null);
          setError(`Couldn’t load the announcements. ${message(e)}`.trim());
        }
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);

  const liveCount = rows ? rows.filter((a) => isLive(a, now)).length : 0;
  const done = () => {
    setTries((n) => n + 1);
    navigate(LIST);
  };

  const list = (
    <section className={isNewVersion ? "coach-page an-page" : "coach-page"}>
      <div className="pe-head">
        <h1>Announcements</h1>
        <Link className={isNewVersion ? "pe-save an-new d-primary" : "pe-save an-new"} to={`${LIST}/new`}>+ New announcement</Link>
      </div>
      {error && (
        <>
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="form-button" onClick={() => setTries((n) => n + 1)}>Try again</button>
        </>
      )}
      {!error && rows === null && <p className="form-notice" aria-busy="true">Loading…</p>}
      {rows && (
        <>
          <p className="form-notice num">{liveCount} on rowers’ Feeds</p>
          {rows.length === 0 ? (
            <p className="form-notice">No announcements yet. Post one and every rower sees it on their Feed.</p>
          ) : (
            <div className="cal-cards">
              {rows.map((a) => (
                <Link key={a.id} to={`${LIST}/${a.id}`} className={`cal-card cal-card-link${isLive(a, now) ? "" : " an-ended"}${a.id === openId ? " an-selected" : ""}`}
                  aria-current={a.id === openId ? "true" : undefined}>
                  <span className="cal-tile cal-tile-brand"><CalIcon name="megaphone" className="cal-icon" /></span>
                  <span className="cal-card-text">
                    <span className="cal-card-title">{a.heading}</span>
                    <span className="cal-card-sub num">{listLine(a, a.createdBy ? names[a.createdBy] ?? null : null, now)}</span>
                  </span>
                  <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
                </Link>
              ))}
            </div>
          )}
          <p className="form-notice">{clickOrTap(isNewVersion, "Click", "Tap")} one to change it or take it down.</p>
        </>
      )}
    </section>
  );

  const detail = openId === null ? null : (
    <AnnouncementEditor key={openId} clubId={clubId} announcementId={openId === "new" ? null : openId} onDone={done} client={client} now={fixedNow} />
  );
  return (
    <SplitView list={list} detail={detail ?? (wide ? <p className="form-notice">Choose an announcement, or post a new one.</p> : null)}
      onBack={() => navigate(LIST)} />
  );
}
