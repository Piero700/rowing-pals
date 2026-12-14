import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { RowerAvatar } from "../rowers/RowerAvatar";
import { useDialog } from "../shared/useDialog";
import { inviteRower, searchRowers, type FoundRower } from "./clubService";

/** Waits this long after the last key before searching. */
export const SEARCH_DELAY_MS = 250;

/** "Invite a rower" (InviteRowerView, decision 25): search rowers and invite them to your club. They see the invitation
 * under Your crew and accept or decline. People already in the club aren't listed. */
export function InviteRowerDialog({
  clubName, myId, memberIds, invitedIds, client, onInvited, onClose,
}: {
  clubName: string;
  myId: string;
  memberIds: ReadonlySet<string>;
  invitedIds: ReadonlySet<string>;
  client?: SupabaseClient;
  /** Runs after each invitation is sent, so the page's Invited list catches up. */
  onInvited: () => void;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<FoundRower[]>([]);
  const [invited, setInvited] = useState<ReadonlySet<string>>(invitedIds);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const [searchError, setSearchError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { initial: field });

  // One search per pause in typing; an answer to an older query is dropped, so a slow one never replaces a newer one.
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const found = await searchRowers(client ?? getSupabase(), query, myId);
        if (!current) return;
        setPeople(found);
        setSearchError(null);
      } catch (e) {
        if (current) setSearchError(`Couldn’t search. ${e instanceof Error ? e.message : ""}`.trim());
      }
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [client, query, myId]);

  async function invite(person: FoundRower) {
    setBusyIds((s) => new Set(s).add(person.id));
    try {
      await inviteRower(client ?? getSupabase(), person.id);
      setInvited((s) => new Set(s).add(person.id));
      setError(null);
      onInvited();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t send the invitation.");
    } finally {
      setBusyIds((s) => {
        const next = new Set(s);
        next.delete(person.id);
        return next;
      });
    }
  }

  const candidates = people.filter((p) => !memberIds.has(p.id));
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>Invite a rower</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" onClick={onClose}>Done</button>
        </div>
        <p>They’ll see the invitation under Your crew and can join {clubName} straight away.</p>
        <input
          ref={field}
          className="cm-search"
          type="search"
          aria-label="Search rowers"
          placeholder="Search rowers"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {searchError && <p className="cal-error" role="alert">{searchError}</p>}
        {error && <p className="cal-error" role="alert">{error}</p>}
        {candidates.length === 0 ? (
          <p className="cal-note cm-centre">{query === "" ? "Search for a rower by name." : "No rowers match that name."}</p>
        ) : (
          <ul className="cm-list">
            {candidates.map((p) => {
              const isInvited = invited.has(p.id);
              return (
                <li key={p.id} className="cm-row">
                  <RowerAvatar name={p.displayName} />
                  <div className="cm-who">
                    <div className="cm-name">{p.displayName}</div>
                    <div className="cm-detail">{p.clubName ?? "No club"}{p.clubIsVerified ? " · Verified club" : ""}</div>
                  </div>
                  <button
                    type="button"
                    className="cal-pill-button"
                    aria-label={`${isInvited ? "Invited" : "Invite"} ${p.displayName}`}
                    aria-pressed={isInvited}
                    disabled={busyIds.has(p.id)}
                    onClick={() => { if (!isInvited) void invite(p); }}
                  >
                    {isInvited ? "Invited" : "Invite"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
