import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { useNow } from "../announcements/useNow";
import { day, kindLabel, listGroups, pieceLabel, status, type Challenge, type ChallengeStanding, type ErgEvent, type ListItem } from "../rules/challengeRules";
import { eventWhen, eventWindow, progress as progressLine, subtitle, when } from "../rules/challengeText";
import { canSetChallenges, loadChallenges, loadStandings } from "./challengeService";
import { loadErgEvents } from "./ergEventService";
import { loadMyClubRole, loadSquads, type ClubSquad } from "./clubService";

interface Loaded {
  rows: Challenge[];
  events: ErgEvent[];
  canSet: boolean;
  viewerId: string | null;
  standings: Record<string, ChallengeStanding[]>;
  squads: ClubSquad[];
}

function Card({ challenge, now, line }: { challenge: Challenge; now: Date; line: { text: string; fraction: number; isDone: boolean } | null }) {
  return (
    <li>
      <Link to={`/challenges/${challenge.id}`} className="ch-card">
        <span className="ch-card-top">
          <span className="cm-pill">{kindLabel(challenge.kind)}</span>
          <span className="cm-detail num">{when(challenge, now)}</span>
        </span>
        <span className="ch-card-title">{challenge.title}</span>
        <span className="cm-detail num">{subtitle(challenge)}</span>
        {line && (
          <>
            <span className="ch-card-progress num">{line.text}</span>
            <span className="ch-bar" aria-hidden="true">
              <span className={`ch-bar-fill${line.isDone ? " ch-done" : challenge.kind !== "club_total" ? " ch-mine" : ""}`} style={{ width: `${Math.min(Math.max(line.fraction, 0), 1) * 100}%` }} />
            </span>
          </>
        )}
      </Link>
    </li>
  );
}

function EventCard({ event, now }: { event: ErgEvent; now: Date }) {
  return (
    <li>
      <Link to={`/challenges/event/${event.id}`} className="ch-card">
        <span className="ch-card-top">
          <span className="cm-pill">{`Club test day · ${pieceLabel(event)}`}</span>
          <span className="cm-detail num">{eventWhen(event, now)}</span>
        </span>
        <span className="ch-card-title">{event.title}</span>
        <span className="cm-detail num">{eventWindow(event)}</span>
      </Link>
    </li>
  );
}

/** Club → Challenges (ChallengesView, decision 91): the club's challenges and erg events in On now (with your progress),
 * Coming up and Finished, each opening its page; coaches, the owner, co-owners and admins (as `can_set_challenges` says) also
 * get New challenge and New erg event. The database lets only those set them, and says so when it refuses. */
export function ChallengesSection({ clubId, client, now: fixed }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const now = useNow(fixed);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [rows, events, canSet, me] = await Promise.all([loadChallenges(sb, clubId), loadErgEvents(sb, clubId), canSetChallenges(sb, clubId), loadMyClubRole(sb).catch(() => null)]);
      // Progress is asked for the ones on now; a challenge whose standings can't be read gets none, as on the iPhone.
      const today = day(fixed ?? new Date());
      const running = rows.filter((c) => status(c, today) === "running");
      const found = await Promise.all(running.map((c) => loadStandings(sb, c.id).catch((): ChallengeStanding[] => [])));
      const squads = running.some((c) => c.kind === "squads") ? await loadSquads(sb, clubId).catch((): ClubSquad[] => []) : [];
      if (token !== latest.current) return;
      setData({ rows, events, canSet, viewerId: me?.id ?? null, standings: Object.fromEntries(running.map((c, i) => [c.id, found[i]])), squads });
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the challenges. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId, fixed]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const shown = data ? listGroups(data.rows, data.events, now) : null;
  const none = shown !== null && shown.onNow.length === 0 && shown.comingUp.length === 0 && shown.finished.length === 0;
  const group = (title: string, items: ListItem[], withProgress = false) =>
    items.length === 0 || !data ? null : (
      <div key={title}>
        <h3 className="pe-heading">{title}</h3>
        <ul className="ch-cards">
          {items.map((item) => item.type === "event"
            ? <EventCard key={item.event.id} event={item.event} now={now} />
            : <Card key={item.challenge.id} challenge={item.challenge} now={now}
                line={withProgress ? progressLine(item.challenge, data.standings[item.challenge.id] ?? [], data.squads, data.viewerId) : null} />)}
        </ul>
      </div>
    );

  return (
    <div className="challenges">
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
        </div>
      )}
      {data === null && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {data && shown && (
        <>
          {data.canSet && (
            <div className="ch-actions">
              <Link className="cal-pill-button" to="/challenges/new">New challenge</Link>
              <Link className="cal-pill-button" to="/challenges/event/new">New club test day</Link>
            </div>
          )}
          {none ? (
            <p className="cm-empty">
              {data.canSet
                ? "No challenges yet. Set one: a personal target, a club total or squad against squad, or a club test day, like a 2k for everyone."
                : "No challenges yet. Your coaches and club admins set them; they show here and on your Feed."}
            </p>
          ) : (
            <>
              {group("On now", shown.onNow, true)}
              {group("Coming up", shown.comingUp)}
              {group("Finished", shown.finished)}
            </>
          )}
        </>
      )}
    </div>
  );
}
