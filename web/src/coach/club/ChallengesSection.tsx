import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { kindLabel, type Challenge } from "../rules/challengeRules";
import { days, when } from "../rules/challengeText";
import { loadChallenges } from "./challengeService";

/** Club → Challenges (ChallengesView's list, decision 91): the club's challenges, the latest-ending first, each opening to
 * see how it's going or change it; New challenge. The database lets coaches, the owner, co-owners and admins set them, and
 * says so when it refuses. */
export function ChallengesSection({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const [rows, setRows] = useState<Challenge[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const found = await loadChallenges(client ?? getSupabase(), clubId);
      if (token !== latest.current) return;
      setRows(found);
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the challenges. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  return (
    <div className="challenges">
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          {rows === null && <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>}
        </div>
      )}
      {rows === null && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {rows !== null && (rows.length === 0 ? (
        <p className="cm-empty">No challenges yet.</p>
      ) : (
        <ul className="cm-list">
          {rows.map((c) => (
            <li key={c.id}>
              <Link to={`/challenges/${c.id}`} className="cm-row cm-open">
                <span className="cm-who">
                  <span className="cm-name">{c.title}</span>
                  <span className="cm-detail num">{`${kindLabel(c.kind)} · ${days(c)} · ${when(c, now)}`}</span>
                </span>
                <span className="cm-chevron" aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ul>
      ))}
      <p className="cal-note">Every rower in the club is in a challenge. It shows in Rankings and on their Feed while it’s on.</p>
      <Link className="cal-pill-button" to="/challenges/new">New challenge</Link>
    </div>
  );
}
