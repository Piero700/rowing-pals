import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { useNow } from "../announcements/useNow";
import { loadMyClubRole } from "../club/clubService";
import { canSetChallenges } from "../club/challengeService";
import { loadBoard, loadErgEvent, loadViewerIsRower } from "../club/ergEventService";
import { eventStatus, isOpenForPosting, isRacedOnTime, pieceLabel, splitMs, type ErgEvent, type ErgEventResult } from "../rules/challengeRules";
import { eventWhen, eventWindow, groupText, ordinal, resultText, durationText } from "../rules/challengeText";
import { useVersion } from "../version/VersionContext";
import { leave } from "./leave";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** One erg event (ErgEventDetailView, decision 91): its piece and window, how to take part while it's open, and the board:
 * each rower's best piece counted for it, fastest first for a distance (furthest for a time), with their group and split.
 * Coaches, the owner, co-owners and admins get Edit. The id comes in as a prop. */
export function ErgEventDetailPage({ clubId, eventId, client, now: fixed }: { clubId: string; eventId: string; client?: SupabaseClient; now?: Date }) {
  const navigate = useNavigate();
  const now = useNow(fixed);
  // The New version styles these pages as dense sub-pages; the Old version keeps its classes.
  const isNewVersion = useVersion().version === "new";
  const sub = isNewVersion ? " d-sub-page" : "";
  const [event, setEvent] = useState<ErgEvent | null>(null);
  const [board, setBoard] = useState<ErgEventResult[]>([]);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [viewerIsRower, setViewerIsRower] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [loaded, allowed, me] = await Promise.all([loadErgEvent(sb, eventId), canSetChallenges(sb, clubId), loadMyClubRole(sb)]);
      const [rows, isRower] = await Promise.all([loadBoard(sb, loaded), loadViewerIsRower(sb, me.id)]);
      if (token !== latest.current) return;
      setEvent(loaded);
      setBoard(rows);
      setCanEdit(allowed);
      setViewerId(me.id);
      setViewerIsRower(isRower);
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the event. ${message(e)}`.trim());
    }
  }, [client, clubId, eventId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const head = (
    <div className="pe-head">
      <button type="button" className="pe-text-button" onClick={() => leave(navigate)}>Back</button>
      <h1>Erg event</h1>
      {canEdit && event ? <Link replace className="pe-text-button pe-text-button-bold" to={`/challenges/event/${event.id}/edit`}>Edit</Link> : <span />}
    </div>
  );

  if (!event) {
    return (
      <section className={`coach-page pe-page${sub}`}>
        {head}
        {error ? (
          <div className="cal-error-row">
            <p className="form-error" role="alert">{error}</p>
            <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
          </div>
        ) : <p className="cal-note" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const piece = pieceLabel(event);
  const place = board.findIndex((r) => r.userId === viewerId);
  const caption = board.length === 0
    ? (isRacedOnTime(event) ? "Fastest first" : "Furthest first")
    : `${board.length} result${board.length === 1 ? "" : "s"}${place >= 0 ? ` · you’re ${ordinal(place + 1)}` : ""}`;

  return (
    <section className={`coach-page pe-page ch-page${sub}`}>
      {head}
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
        </div>
      )}
      <p className="cm-pill ch-kind">{`Erg event · ${piece}`}</p>
      <h2 className="ch-title">{event.title}</h2>
      <p className="cal-note num">{eventWindow(event)}</p>
      <p className="ee-when num">{eventWhen(event, now)}</p>

      {viewerIsRower && isOpenForPosting(event, now) && (
        <div className="cd-card">
          <p className="ee-card-title num">{`Row your ${piece} and post it`}</p>
          <p className="cal-note num">{`Post it from the Rowing Pals app as usual. With a ${piece} as the main piece, the post screen offers “Count for ${event.title}”, on already.`}</p>
        </div>
      )}

      <div className="pe-item-head">
        <h3 className="pe-heading">Board</h3>
        <span className="cal-note num">{caption}</span>
      </div>
      {board.length === 0 ? (
        <p className="cal-note num">{eventStatus(event, now) === "upcoming" ? `Results show here once rowers post their ${piece}.` : "No results yet."}</p>
      ) : (
        <ul className="cm-list">
          {board.map((r, i) => {
            const mine = r.userId === viewerId;
            return (
              <li key={r.userId}>
                <Link to={`/rowers/${r.userId}`} className="ee-row">
                  <span className={`ch-place num${i === 0 ? " ch-first" : ""}`}>{i + 1}</span>
                  <span className="ee-who">
                    <span className={`ch-name${mine ? " ch-mine-text" : ""}`}>{mine ? "You" : r.displayName}</span>
                    <span className="cm-detail">{groupText(r)}</span>
                  </span>
                  <span className="ee-result">
                    <span className="num">{resultText(r, event)}</span>
                    <span className="cm-detail num">{durationText(Math.round(splitMs(r)))}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
