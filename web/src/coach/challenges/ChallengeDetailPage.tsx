import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { useNow } from "../announcements/useNow";
import { loadMyClubRole, loadSquads, type ClubSquad } from "../club/clubService";
import { canSetChallenges, loadChallenge, loadStandings } from "../club/challengeService";
import { clubTotal, contributors, kindLabel, squadRows, targetRows, type Challenge, type ChallengeStanding } from "../rules/challengeRules";
import { days, metres, when } from "../rules/challengeText";
import { useVersion } from "../version/VersionContext";
import { leave } from "./leave";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** A progress bar (ChallengeBar): yours in brand blue, a finished target in success green, everyone else's in ink. */
function Bar({ fraction, mine = false, done = false }: { fraction: number; mine?: boolean; done?: boolean }) {
  const width = Math.min(Math.max(fraction, 0), 1) * 100;
  return (
    <span className="ch-bar" aria-hidden="true">
      <span className={`ch-bar-fill${done ? " ch-done" : mine ? " ch-mine" : ""}`} style={{ width: `${width}%` }} />
    </span>
  );
}

function PersonRow({ place, name, userId, value, fraction, done, viewerId }: { place: number; name: string; userId: string; value: string; fraction: number; done: boolean; viewerId: string | null }) {
  const mine = userId === viewerId;
  return (
    <li className="ch-person">
      <Link to={`/rowers/${userId}`} className="ch-person-link">
        <span className="ch-person-top">
          <span className={`ch-place num${place === 1 ? " ch-first" : ""}`}>{place}</span>
          <span className={`ch-name${mine ? " ch-mine-text" : ""}`}>{mine ? "You" : name}</span>
          {done && <span className="ch-tick" role="img" aria-label="Done">✓</span>}
          <span className="ch-value num">{value}</span>
        </span>
        <Bar fraction={fraction} mine={mine} done={done} />
      </Link>
    </li>
  );
}

/** One challenge (ChallengeDetailView, decision 91). A personal target: your progress, then every rower's bar, ticked when
 * done. A club total: the club's bar and who's rowed the most of it. Squad against squad: the squads on metres per rower,
 * each opening to its rowers. Coaches, the owner, co-owners and admins get Edit. The id comes in as a prop. */
export function ChallengeDetailPage({ clubId, challengeId, client, now: fixed }: { clubId: string; challengeId: string; client?: SupabaseClient; now?: Date }) {
  const navigate = useNavigate();
  const now = useNow(fixed);
  // The New version styles these pages as dense sub-pages; the Old version keeps its classes.
  const isNewVersion = useVersion().version === "new";
  const sub = isNewVersion ? " d-sub-page" : "";
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [standings, setStandings] = useState<ChallengeStanding[]>([]);
  const [squads, setSquads] = useState<ClubSquad[]>([]);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [loaded, rows, allowed, me] = await Promise.all([loadChallenge(sb, challengeId), loadStandings(sb, challengeId), canSetChallenges(sb, clubId), loadMyClubRole(sb)]);
      const squadList = loaded.kind === "squads" ? await loadSquads(sb, clubId) : [];
      if (token !== latest.current) return;
      setChallenge(loaded);
      setStandings(rows);
      setSquads(squadList);
      setCanEdit(allowed);
      setViewerId(me.id);
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the challenge. ${message(e)}`.trim());
    }
  }, [client, clubId, challengeId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const toggle = (id: string) => setOpen((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const head = (
    <div className="pe-head">
      <button type="button" className="pe-text-button" onClick={() => leave(navigate)}>Back</button>
      <h1>Challenge</h1>
      {canEdit && challenge ? <Link replace className="pe-text-button pe-text-button-bold" to={`/challenges/${challenge.id}/edit`}>Edit</Link> : <span />}
    </div>
  );

  if (!challenge) {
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

  const target = challenge.targetM ?? 0;
  const mineRow = standings.find((s) => s.userId === viewerId);
  const myMetres = mineRow?.metres ?? 0;
  const rows = targetRows(standings, target);
  const total = clubTotal(standings);
  const who = contributors(standings);
  const top = who[0]?.metres ?? 1;
  const ranked = squadRows(standings, squads, challenge.squadIds);
  const best = ranked[0]?.perRowerM ?? 1;

  return (
    <section className={`coach-page pe-page ch-page${sub}`}>
      {head}
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
        </div>
      )}
      <p className="cm-pill ch-kind">{kindLabel(challenge.kind)}</p>
      <h2 className="ch-title">{challenge.title}</h2>
      <p className="cal-note num">{`${days(challenge)} · ${when(challenge, now)}`}</p>
      <p className="cal-note">
        {challenge.kind === "target" && `Everyone aims for ${metres(target)} on the erg. Metres on the leaderboards count, as in Rankings.`}
        {challenge.kind === "club_total" && `The club rows ${metres(target)} together. Every rower’s metres on the leaderboards count.`}
        {challenge.kind === "squads" && "Squads race on metres per rower, so a bigger squad doesn’t win by size. Metres on the leaderboards count."}
      </p>

      {challenge.kind === "target" && (
        <>
          {mineRow && (
            <div className="cd-card">
              <p className={`ch-overline${myMetres >= target ? " cd-success" : ""}`}>{myMetres >= target ? "You’ve done it" : "You"}</p>
              <p className="ch-big num">{`${metres(myMetres)} of ${metres(target)}`}</p>
              <Bar fraction={myMetres / Math.max(target, 1)} mine done={myMetres >= target} />
            </div>
          )}
          <div className="pe-item-head">
            <h3 className="pe-heading">Rowers</h3>
            <span className="cal-note num">{`${rows.filter((r) => r.isDone).length} of ${rows.length} done`}</span>
          </div>
          <ul className="cm-list">
            {rows.map((r, i) => <PersonRow key={r.standing.userId} place={i + 1} name={r.standing.displayName} userId={r.standing.userId} value={metres(r.standing.metres)} fraction={r.progress} done={r.isDone} viewerId={viewerId} />)}
          </ul>
        </>
      )}

      {challenge.kind === "club_total" && (
        <>
          <div className="cd-card">
            <p className={`ch-overline${total >= target ? " cd-success" : ""}`}>{total >= target ? "Done together" : "The club"}</p>
            <p className="ch-big num">{`${metres(total)} of ${metres(target)}`}</p>
            <Bar fraction={total / Math.max(target, 1)} done={total >= target} />
            {mineRow && <p className="cal-note num">{`Your share: ${metres(myMetres)}`}</p>}
          </div>
          <div className="pe-item-head">
            <h3 className="pe-heading">Who’s rowed it</h3>
            <span className="cal-note num">{`${who.length} rower${who.length === 1 ? "" : "s"}`}</span>
          </div>
          {who.length === 0 ? <p className="cal-note">Nobody’s rowed any of it yet.</p> : (
            <ul className="cm-list">
              {who.map((r, i) => <PersonRow key={r.userId} place={i + 1} name={r.displayName} userId={r.userId} value={metres(r.metres)} fraction={r.metres / Math.max(top, 1)} done={false} viewerId={viewerId} />)}
            </ul>
          )}
        </>
      )}

      {challenge.kind === "squads" && (
        <>
          <h3 className="pe-heading">Squads</h3>
          <ul className="ch-squads">
            {ranked.map((squad, i) => {
              const mine = squad.members.some((m) => m.userId === viewerId);
              const isOpen = open.has(squad.id);
              return (
                <li key={squad.id} className="cd-card">
                  <button type="button" className="ch-squad-button" aria-expanded={isOpen} onClick={() => toggle(squad.id)}>
                    <span className="ch-person-top">
                      <span className={`ch-place num${i === 0 ? " ch-first" : ""}`}>{i + 1}</span>
                      <span className={`ch-name${mine ? " ch-mine-text" : ""}`}>{squad.name}</span>
                      <span className="ch-value num">{`${metres(squad.perRowerM)} a rower`}</span>
                    </span>
                    <Bar fraction={squad.perRowerM / Math.max(best, 1)} mine={mine} />
                    <span className="cal-note num">{`${metres(squad.totalM)} in all · ${squad.members.length} rower${squad.members.length === 1 ? "" : "s"}${mine ? " · your squad" : ""}`}</span>
                  </button>
                  {isOpen && (
                    <ul className="ch-members">
                      {squad.members.map((m) => (
                        <li key={m.userId} className="ch-member">
                          <span className={m.userId === viewerId ? "ch-mine-text" : ""}>{m.displayName}</span>
                          <span className="num">{metres(m.metres)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

