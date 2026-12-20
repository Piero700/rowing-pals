import { useEffect, useState } from "react";
import { FormError } from "../auth/FormBits";
import { messageFor } from "../auth/authService";
import { GroupedCard } from "../components/GroupedCard";
import { GroupedRow } from "../components/GroupedRow";
import { getSupabase } from "../lib/supabase";
import { deleteMyAccount } from "../setup/setupService";
import { leaveClub, loadClubName, loadIsCox, signOut } from "./accountService";
import { loadCoxBoats, saveCoxBoats, type CoxBoats } from "../week/coxBoats";
import { GoCard } from "../go/GoCard";
import { GoLink } from "../go/GoLink";
import { hasSafetyDetails } from "../go/safetyService";
import { requestReplay } from "../tour/tourStore";

type Confirming = "leave" | "delete" | null;

interface Props {
  username: string | null;
  onBack: () => void;
  onLeftClub: () => void;
  onSignedOut: () => void;
}

/** Username, club, Leave club, Sign out, Delete account. Confirmations sit on the page. */
export function AccountScreen({ username, onBack, onLeftClub, onSignedOut }: Props) {
  const [clubName, setClubName] = useState<string | null>(null);
  const [isCox, setIsCox] = useState(false);
  const [coxBoats, setCoxBoats] = useState<CoxBoats>(loadCoxBoats);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  // My safety details (decision 137): only where the database has them.
  const [safety, setSafety] = useState(false);

  useEffect(() => {
    let live = true;
    loadClubName(getSupabase())
      .then((name) => live && setClubName(name))
      .catch(() => undefined);
    loadIsCox(getSupabase())
      .then((cox) => live && setIsCox(cox))
      .catch(() => undefined);
    hasSafetyDetails(getSupabase())
      .then((there) => live && setSafety(there))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  async function run(action: () => Promise<void>, then: () => void) {
    setError(null);
    setBusy(true);
    try {
      await action();
      then();
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }

  if (deleted) {
    return (
      <main className="form-page">
        <h1>Account</h1>
        <p className="form-notice" role="status">Your account has been deleted.</p>
        <button className="form-button" type="button" onClick={onSignedOut}>
          Done
        </button>
      </main>
    );
  }

  const club = clubName ?? "your club";
  return (
    <main className="form-page">
      <header className="go-header">
        <h1>Account</h1>
        {username && <span className="go-crumb">/ @{username}</span>}
        <span className="go-header-grow" />
        <button className="go-quiet" type="button" onClick={onBack}>
          Back to your week
        </button>
      </header>
      <GroupedCard>
        <GroupedRow label="Username">{username ? `@${username}` : ""}</GroupedRow>
        <GroupedRow label="Club">{clubName ?? ""}</GroupedRow>
      </GroupedCard>
      {safety && (
        <>
          <div className="form-gap" />
          <GoCard>
            <GoLink className="go-link-row" to="/safety">
              <span>My safety details</span>
              <span className="go-row-value go-faint">Emergency contact, medical notes</span>
            </GoLink>
          </GoCard>
        </>
      )}
      {isCox && (
        <>
          <div className="form-gap" />
          <GroupedCard>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor="cox-boats">Boats in your week</label>
              <span className="grouped-row-value">
                <select id="cox-boats" className="grouped-input" value={coxBoats} onChange={(e) => {
                  const next = e.target.value as CoxBoats;
                  setCoxBoats(next);
                  saveCoxBoats(next);
                }}>
                  <option value="mine">Only my boat</option>
                  <option value="every">Every boat</option>
                </select>
              </span>
            </div>
          </GroupedCard>
        </>
      )}
      <div className="form-gap" />
      <GroupedCard>
        {/* The first-time tour (decision 137): back to the week, where it shows again. */}
        <button className="grouped-button" type="button" onClick={() => {
          requestReplay("go");
          onBack();
        }}>
          <GroupedRow label="Show the tour again" />
        </button>
      </GroupedCard>
      <div className="form-gap" />
      <GroupedCard>
        <button className="grouped-button form-link-destructive" type="button" disabled={busy} onClick={() => setConfirming("leave")}>
          <GroupedRow label="Leave club" />
        </button>
        <button className="grouped-button" type="button" disabled={busy} onClick={() => run(() => signOut(getSupabase()), onSignedOut)}>
          <GroupedRow label="Sign out" />
        </button>
        <button
          className="grouped-button form-link-destructive"
          type="button"
          disabled={busy}
          onClick={() => setConfirming("delete")}
        >
          <GroupedRow label="Delete account" />
        </button>
      </GroupedCard>
      <FormError message={error} />
      {confirming === "leave" && (
        <div role="alertdialog" aria-label={`Leave ${club}?`}>
          <p className="form-notice"><strong>Leave {club}?</strong></p>
          <p className="form-notice">Your posts, metres and PBs stay yours. You can join a club again any time.</p>
          <button className="form-link form-link-destructive" type="button" disabled={busy} onClick={() => run(() => leaveClub(getSupabase()), onLeftClub)}>
            Leave
          </button>
          <button className="form-link" type="button" disabled={busy} onClick={() => setConfirming(null)}>
            Cancel
          </button>
        </div>
      )}
      {confirming === "delete" && (
        <div role="alertdialog" aria-label="Delete your account?">
          <p className="form-notice"><strong>Delete your account?</strong></p>
          <p className="form-notice">This permanently deletes your account and everything you’ve posted. This can’t be undone.</p>
          <button
            className="form-link form-link-destructive"
            type="button"
            disabled={busy}
            onClick={() => run(() => deleteMyAccount(getSupabase()), () => setDeleted(true))}
          >
            Delete
          </button>
          <button className="form-link" type="button" disabled={busy} onClick={() => setConfirming(null)}>
            Cancel
          </button>
        </div>
      )}
    </main>
  );
}
