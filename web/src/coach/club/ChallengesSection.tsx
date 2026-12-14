import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { useNow } from "../announcements/useNow";
import { day, groups, kindLabel, status, type Challenge, type ChallengeStanding } from "../rules/challengeRules";
import { progress as progressLine, subtitle, when } from "../rules/challengeText";
import { canSetChallenges, loadChallenges, loadStandings } from "./challengeService";
import { loadMyClubRole, loadSquads, type ClubSquad } from "./clubService";

interface Loaded {
  rows: Challenge[];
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

/** Club → Challenges (ChallengesView, decision 91): the club's challenges in On now (with your progress), Coming up and
 * Finished, each opening its page; coaches, the owner, co-owners and admins (as `can_set_challenges` says) also get New
 * challenge. The database lets only those set them, and says so when it refuses. */
export function ChallengesSection({ clubId, client, now: fixed }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const now = useNow(fixed);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [rows, canSet, me] = await Promise.all([loadChallenges(sb, clubId), canSetChallenges(sb, clubId), loadMyClubRole(sb).catch(() => null)]);
      // Progress is asked for the ones on now; a challenge whose standings can't be read gets none, as on the iPhone.
      const today = day(fixed ?? new Date());
      const running = rows.filter((c) => status(c, today) === "running");
      const found = await Promise.all(running.map((c) => loadStandings(sb, c.id).catch((): ChallengeStanding[] => [])));
      const squads = running.some((c) => c.kind === "squads") ? await loadSquads(sb, clubId).catch((): ClubSquad[] => []) : [];
      if (token !== latest.current) return;
      setData({ rows, canSet, viewerId: me?.id ?? null, standings: Object.fromEntries(running.map((c, i) => [c.id, found[i]])), squads });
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

  const shown = data ? groups(data.rows, day(now)) : null;
  const none = shown !== null && shown.onNow.length === 0 && shown.comingUp.length === 0 && shown.finished.length === 0;
  const group = (title: string, items: Challenge[], withProgress = false) =>
    items.length === 0 || !data ? null : (
      <div key={title}>
        <h3 className="pe-heading">{title}</h3>
        <ul className="ch-cards">
          {items.map((c) => (
            <Card key={c.id} challenge={c} now={now} line={withProgress ? progressLine(c, data.standings[c.id] ?? [], data.squads, data.viewerId) : null} />
          ))}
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
          {data.canSet && <Link className="cal-pill-button" to="/challenges/new">New challenge</Link>}
          {none ? (
            <p className="cm-empty">
              {data.canSet
                ? "No challenges yet. Set one: a personal target, a club total or squad against squad."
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
