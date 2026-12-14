import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { clubTests, type ClubTestRow } from "../rowers/rowersService";
import { canManageMembers, type ClubRole } from "../rules/clubRole";
import { AddClubTestDialog } from "./AddClubTestDialog";
import { deleteClubTest, loadMyClubRole } from "./clubService";

/** Club → Club tests (decision 28): the tests the club added next to the nine standard ones, read by `clubTests` (the same
 * read Add a test score uses). Club admins and above (not a coach who is a plain member) get Add a club test and a Delete
 * on each, as on the iPhone's Tests screen. Deleting asks first: it takes every result posted to the test with it. */
export function ClubTestsSection({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  const [tests, setTests] = useState<ClubTestRow[] | null>(null);
  const [role, setRole] = useState<ClubRole>("member");
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<ClubTestRow | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const [rows, me] = await Promise.all([clubTests(sb, clubId, true), loadMyClubRole(sb)]);
      if (token !== latest.current) return;
      setTests(rows);
      setRole(me.role);
      setError(null);
    } catch (e) {
      if (token === latest.current) setError(`Couldn’t load the club tests. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const canManage = canManageMembers(role);

  async function remove(test: ClubTestRow) {
    setAsking(null);
    setActionError(null);
    try {
      await deleteClubTest(client ?? getSupabase(), test.id);
    } catch (e) {
      setActionError(e instanceof Error && e.message ? e.message : "Couldn’t delete the test.");
      return;
    }
    await load();
  }

  return (
    <div className="club-tests">
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          {tests === null && <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>}
        </div>
      )}
      {tests === null && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {tests !== null && (tests.length === 0 ? (
        <p className="cm-empty">Your club has no tests of its own yet.</p>
      ) : (
        <ul className="cm-list">
          {tests.map((t) => (
            <li key={t.id} className="cm-row">
              <span className="cm-who">
                <span className="cm-name num">{t.label}</span>
                <span className="cm-detail">{t.distanceM !== null ? "Distance: fastest time ranks first" : "Time: furthest distance ranks first"}</span>
              </span>
              {canManage && <button type="button" className="cal-text-button cd-delete" aria-label={`Delete the ${t.label} test`} onClick={() => setAsking(t)}>Delete</button>}
            </li>
          ))}
        </ul>
      ))}
      {actionError && <p className="cal-error" role="alert">{actionError}</p>}
      <p className="cal-note">Every member of your club sees these under Test results next to the nine standard tests.</p>
      {canManage && <button type="button" className="cal-pill-button" disabled={tests === null} onClick={() => setAdding(true)}>Add a club test</button>}
      {adding && tests !== null && <AddClubTestDialog existing={tests} client={client} onAdded={load} onClose={() => setAdding(false)} />}
      {asking && (
        <SeriesChoice
          title={`Delete the ${asking.label} test?`}
          message="Its leaderboard and every result posted to it are deleted for the whole club. The sessions stay on the feed."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove(asking) }]}
          dismissLabel="Cancel"
          onDismiss={() => setAsking(null)}
        />
      )}
    </div>
  );
}
