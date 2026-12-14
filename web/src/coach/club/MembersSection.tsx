import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { RowerAvatar } from "../rowers/RowerAvatar";
import { capitalised } from "../rules/capitalised";
import { canMakeCoach, canManageMembers, canRemove, assignableRoles, clubRoleLabel, type ClubRole } from "../rules/clubRole";
import {
  clubInviteCode, deleteClub, inviteCodeMessage, inviteRower, leaveClub, loadClubMembers, loadInvitations, loadJoinRequests, loadMyClubRole,
  removeClubMember, respondToJoinRequest, setClubCoach, setClubRole, transferClubOwnership, withdrawInvitation,
  type ClubInvitation, type ClubPerson,
} from "./clubService";
import { InviteRowerDialog } from "./InviteRowerDialog";
import { MemberDialog } from "./MemberDialog";

interface Loaded {
  myId: string;
  myRole: ClubRole;
  members: ClubPerson[];
  requests: ClubPerson[];
  invitations: ClubInvitation[];
  code: string | null;
}

/** Where an error is shown: under the card whose action caused it. */
type Area = "requests" | "invite" | "members" | "ownership";
const NO_ERRORS: Record<Area, string | null> = { requests: null, invite: null, members: null, ownership: null };

type Ask = null | "newCode" | "leave" | "delete" | "pickOwner" | { handOverTo: ClubPerson };

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** Club → Members (ManageClubView, ClubMemberSheet, InviteRowerView; decisions 25, 26, 39): join requests to accept or
 * decline, Invite a rower and the invite code, invitations, the members with their roles, and for the owner Hand over
 * ownership and Delete club (anyone else can Leave club). Every change is checked again by the database, which says why
 * when it refuses. A rower below admin sees the members and Leave club only. `ownerActions="hidden"` (new version's Club page)
 * leaves the owner's Hand over ownership and Delete club to that page's Owner only card; Leave club stays for everyone else. */
export function MembersSection({ clubId, clubName, client, onClubGone, ownerActions = "inline" }: { clubId: string; clubName: string | null; client?: SupabaseClient; onClubGone?: () => void; ownerActions?: "inline" | "hidden" }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState(NO_ERRORS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [managed, setManaged] = useState<ClubPerson | null>(null);
  const [inviting, setInviting] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const latest = useRef(0);
  const mounted = useRef(true);
  const home = useRef<HTMLDivElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const supabase = useCallback(() => client ?? getSupabase(), [client]);

  // Reads everything again. An older answer never replaces a newer one, and what is on screen stays until the new one is in.
  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = supabase();
      const me = await loadMyClubRole(sb);
      const managing = canManageMembers(me.role);
      const [members, requests, invitations, code] = await Promise.all([
        loadClubMembers(sb, clubId),
        managing ? loadJoinRequests(sb, clubId) : Promise.resolve([]),
        managing ? loadInvitations(sb, clubId) : Promise.resolve([]),
        managing ? clubInviteCode(sb).catch(() => null) : Promise.resolve(null),
      ]);
      if (token !== latest.current || !mounted.current) return;
      setData({ myId: me.id, myRole: me.role, members, requests, invitations, code });
      setLoadError(null);
    } catch (e) {
      if (token === latest.current && mounted.current) setLoadError(`Couldn’t load the members. ${message(e, "")}`.trim());
    }
  }, [supabase, clubId]);

  useEffect(() => {
    void load();
    // Requests, answers and members appear when you come back to the tab (the iPhone updates live).
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  /** Runs one change, shows the database's words under `area` if it refuses, then reads everything again (the iPhone does
   * both). `leaves` marks a change after which the coach has no club: the shell hears of it instead of reloading. */
  async function perform(area: Area, change: () => Promise<void>, leaves = false): Promise<void> {
    setBusy(true);
    setNotice(null);
    setErrors(NO_ERRORS);
    try {
      await change();
      if (leaves) {
        onClubGone?.();
        return;
      }
    } catch (e) {
      setErrors((all) => ({ ...all, [area]: message(e, "Couldn’t do that.") }));
    } finally {
      if (mounted.current) setBusy(false);
    }
    await load();
    // The button that was pressed may have gone, or been disabled while the change ran: focus falls back to the section.
    if (mounted.current && (!document.activeElement || document.activeElement === document.body)) home.current?.focus();
  }

  async function copyCode(code: string) {
    setNotice(null);
    setErrors((all) => ({ ...all, invite: null }));
    try {
      await navigator.clipboard.writeText(inviteCodeMessage(clubName ?? "the club", code));
      setNotice("Copied.");
    } catch {
      setErrors((all) => ({ ...all, invite: "Couldn’t copy. Select the code and copy it by hand." }));
    }
  }

  if (!data) {
    return loadError ? (
      <div className="cal-error-row">
        <p className="form-error" role="alert">{loadError}</p>
        <button type="button" className="cal-text-button" onClick={() => { setLoadError(null); void load(); }}>Try again</button>
      </div>
    ) : (
      <p className="cal-note" aria-busy="true">Loading…</p>
    );
  }

  const { myId, myRole, members, requests, invitations, code } = data;
  const sb = supabase();
  const managing = canManageMembers(myRole);
  const others = members.filter((m) => m.id !== myId);
  const club = clubName ?? "the club";
  const err = (area: Area) => errors[area] && <p className="cal-error" role="alert">{errors[area]}</p>;
  // A member who rows has a page of their own; a requester, an invitee or a coach who doesn't row is only a name.
  const personRow = (p: ClubPerson, detail: string, actions: React.ReactNode, linked = false, detailClass = "cm-detail") => (
    <li key={p.id} className="cm-row">
      <RowerAvatar name={p.displayName} />
      <div className="cm-who">
        {linked ? <Link className="cm-name cm-link" to={`/rowers/${p.id}`}>{p.displayName}</Link> : <div className="cm-name">{p.displayName}</div>}
        <div className={detailClass}>{detail}</div>
      </div>
      <div className="cm-actions">{actions}</div>
    </li>
  );
  const empty = (text: string) => <p className="cm-empty">{text}</p>;

  return (
    <div className="members" ref={home} tabIndex={-1}>
      {loadError && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{loadError}</p>
          <button type="button" className="cal-text-button" onClick={() => { setLoadError(null); void load(); }}>Try again</button>
        </div>
      )}
      <p className="cal-note">{`You are ${myRole === "owner" ? "the owner" : `${myRole === "admin" ? "an" : "a"} ${clubRoleLabel(myRole).toLowerCase()}`} of ${club}.`}</p>
      <fieldset className="pe-fieldset" disabled={busy}>
        {managing && (
          <>
            <h3 className="pe-heading num">{`Join requests · ${requests.length}`}</h3>
            {requests.length === 0 ? empty("No pending requests.") : (
              <ul className="cm-list">
                {requests.map((p) => personRow(p, capitalised(p.category), (
                  <>
                    <button type="button" className="cal-text-button" aria-label={`Decline ${p.displayName}`} onClick={() => void perform("requests", () => respondToJoinRequest(sb, p.id, false))}>Decline</button>
                    <button type="button" className="cal-pill-button" aria-label={`Accept ${p.displayName}`} onClick={() => void perform("requests", () => respondToJoinRequest(sb, p.id, true))}>Accept</button>
                  </>
                )))}
              </ul>
            )}
            {err("requests")}

            <h3 className="pe-heading">Invite</h3>
            <button type="button" className="cal-pill-button" onClick={() => setInviting(true)}>Invite a rower</button>
            {code && (
              <div className="cm-code-card">
                <div className="cm-who">
                  <div className="cm-name">Invite code</div>
                  <code className="cm-code num">{code}</code>
                </div>
                <button type="button" className="cal-text-button" onClick={() => setAsk("newCode")}>New</button>
                <button type="button" className="cal-pill-button" onClick={() => void copyCode(code)}>Copy</button>
              </div>
            )}
            {code && <p className="cal-note">Copy puts the invitation, with the code in it, on your clipboard to paste into a message.</p>}
            {err("invite")}
            {notice && <p className="form-notice" role="status">{notice}</p>}

            {invitations.length > 0 && (
              <>
                <h3 className="pe-heading num">{`Invited · ${invitations.length}`}</h3>
                <ul className="cm-list">
                  {invitations.map(({ person, isDeclined }) => personRow(person, isDeclined ? "Declined the invitation" : "Hasn’t answered yet", isDeclined ? (
                    <>
                      <button type="button" className="cal-text-button" aria-label={`Clear invitation to ${person.displayName}`} onClick={() => void perform("invite", () => withdrawInvitation(sb, person.id))}>Clear</button>
                      <button type="button" className="cal-pill-button" aria-label={`Invite ${person.displayName} again`} onClick={() => void perform("invite", () => inviteRower(sb, person.id))}>Invite again</button>
                    </>
                  ) : (
                    <button type="button" className="cal-text-button" aria-label={`Withdraw invitation to ${person.displayName}`} onClick={() => void perform("invite", () => withdrawInvitation(sb, person.id))}>Withdraw</button>
                  ), false, isDeclined ? "cm-detail cm-declined" : "cm-detail"))}
                </ul>
              </>
            )}
          </>
        )}

        <h3 className="pe-heading num">{`Members · ${members.length}`}</h3>
        {members.length === 0 ? empty("No members yet.") : (
          <ul className="cm-list">
            {members.map((p) => personRow(p, p.isCoach ? `${clubRoleLabel(p.role)} · Coach` : clubRoleLabel(p.role), (
              canMakeCoach(myRole) ? (
                // The owner and co-owners can make anyone a coach, themselves included.
                <button type="button" className="cal-text-button" aria-label={`Manage ${p.displayName}`} onClick={() => setManaged(p)}>Manage</button>
              ) : p.id === myId ? (
                <span className="cm-pill">You</span>
              ) : canRemove(myRole, p.role) || assignableRoles(myRole, p.role).length > 0 ? (
                <button type="button" className="cal-text-button" aria-label={`Manage ${p.displayName}`} onClick={() => setManaged(p)}>Manage</button>
              ) : null
            ), p.isRower))}
          </ul>
        )}
        {err("members")}

        {!(ownerActions === "hidden" && myRole === "owner") && <h3 className="pe-heading">{myRole === "owner" ? "Ownership" : "Membership"}</h3>}
        {myRole === "owner" ? (ownerActions === "hidden" ? null : (
          <>
            <div className="cm-card">
              <button type="button" className="cm-card-button" disabled={others.length === 0} onClick={() => setAsk("pickOwner")}>Hand over ownership</button>
              <button type="button" className="cm-card-button cm-card-destructive" onClick={() => setAsk("delete")}>Delete club</button>
            </div>
            <p className="cal-note">{others.length === 0 ? "You’re the only member. Delete the club to leave it." : "To leave, hand the club over to another member or delete it."}</p>
          </>
        )) : (
          <div className="cm-card">
            <button type="button" className="cm-card-button cm-card-destructive" onClick={() => setAsk("leave")}>Leave club</button>
          </div>
        )}
        {err("ownership")}
      </fieldset>

      {inviting && (
        <InviteRowerDialog
          clubName={club}
          myId={myId}
          memberIds={new Set(members.map((m) => m.id))}
          invitedIds={new Set(invitations.filter((i) => !i.isDeclined).map((i) => i.person.id))}
          client={client}
          onInvited={() => void load()}
          onClose={() => setInviting(false)}
        />
      )}
      {managed && (
        <MemberDialog
          person={managed}
          myRole={myRole}
          isMe={managed.id === myId}
          onSave={(role, isCoach) => {
            if (role === null && isCoach === null) return;
            void perform("members", async () => {
              if (role !== null) await setClubRole(sb, managed.id, role);
              if (isCoach !== null) await setClubCoach(sb, managed.id, isCoach);
            });
          }}
          onRemove={() => void perform("members", () => removeClubMember(sb, managed.id))}
          onClose={() => setManaged(null)}
        />
      )}
      {ask === "newCode" && (
        <SeriesChoice
          title="Make a new invite code?"
          message="The old code will stop working."
          choices={[{ label: "New code", onChoose: () => { setAsk(null); void perform("invite", async () => { await clubInviteCode(sb, true); }); } }]}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
      {ask === "pickOwner" && (
        <SeriesChoice
          title="Hand over ownership to…"
          message=""
          choices={others.map((p) => ({ label: p.displayName, onChoose: () => setAsk({ handOverTo: p }) }))}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
      {typeof ask === "object" && ask !== null && (
        <SeriesChoice
          title={`Make ${ask.handOverTo.displayName} the owner?`}
          message="They’ll run the club. You’ll stay on as a co-owner and can leave afterwards."
          choices={[{ label: "Hand over", onChoose: () => { setAsk(null); void perform("ownership", () => transferClubOwnership(sb, ask.handOverTo.id)); } }]}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
      {ask === "delete" && (
        <SeriesChoice
          title={`Delete ${club}?`}
          message="Everyone in it will be left without a club. Their sessions, metres and PBs stay theirs. This can’t be undone."
          choices={[{ label: "Delete club", destructive: true, onChoose: () => { setAsk(null); void perform("ownership", () => deleteClub(sb), true); } }]}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
      {ask === "leave" && (
        <SeriesChoice
          title={`Leave ${club}?`}
          message="Your sessions, metres and PBs stay yours. You can join a club again any time."
          choices={[{ label: "Leave", destructive: true, onChoose: () => { setAsk(null); void perform("ownership", () => leaveClub(sb), true); } }]}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
    </div>
  );
}
