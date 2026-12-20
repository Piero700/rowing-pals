import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { signOut } from "../../account/accountService";
import { getSupabase } from "../../lib/supabase";
import { normalised, problem as usernameProblem } from "../../rules/username";
import { deleteMyAccount, setUsername, usernameAvailable } from "../../setup/setupService";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { requestReplay } from "../../tour/tourStore";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { prepareAvatar } from "./avatarImage";
import { avatarUrl, loadMyProfile, removeAvatar, saveDisplayName, setAvatar, type MyProfile } from "./profileService";

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/** Profile (CoachProfileView, EditProfileView, SettingsView's account rows): the coach's name, username and picture, their club, Log
 * out and Delete account. Alerts and the other settings stay in the iPhone app. `onSignedOut` runs after sign-out or a
 * deleted account, and the gate then shows sign-in. */
export function ProfilePage({ clubName = null, onSignedOut, client }: { clubName?: string | null; onSignedOut?: () => void; client?: SupabaseClient }) {
  const nameId = useId();
  const usernameId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [username, setUsernameText] = useState("");
  const [free, setFree] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    const token = ++latest.current;
    try {
      const sb = client ?? getSupabase();
      const mine = await loadMyProfile(sb);
      const url = await avatarUrl(sb, mine.avatarPath);
      if (token !== latest.current) return;
      setProfile(mine);
      setName(mine.displayName);
      setUsernameText(mine.username ?? "");
      setPhoto(url);
      setLoadError(null);
    } catch (e) {
      if (token === latest.current) setLoadError(`Couldn’t load your profile. ${messageOf(e, "")}`.trim());
    }
  }, [client]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  const trimmed = name.trim();
  const nameDirty = profile !== null && trimmed !== profile.displayName;
  const usernameDirty = profile !== null && normalised(username) !== (profile.username ?? "");
  const usernameIssue = usernameDirty ? usernameProblem(username) : null;
  const dirty = nameDirty || usernameDirty;
  useUnsavedGuard(dirty);

  // Asks the database whether a changed username is free once typing pauses; a late answer for older text is dropped.
  useEffect(() => {
    setFree(null);
    if (!usernameDirty || usernameProblem(username) !== null) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const ok = await usernameAvailable(client ?? getSupabase(), username);
        if (!cancelled) setFree(ok);
      } catch {
        /* the check is a courtesy: Save still answers */
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, usernameDirty, client]);

  const usernameNote = usernameIssue ?? (usernameDirty && free !== null ? (free ? `@${normalised(username)} is free.` : "That username is taken. Try another.") : null);
  const canSave = dirty && trimmed !== "" && usernameIssue === null && free !== false && !saving;

  async function save() {
    if (!profile || !canSave) return;
    setSaving(true);
    setNameError(null);
    let current = profile;
    try {
      const sb = client ?? getSupabase();
      if (usernameDirty) {
        const saved = await setUsername(sb, username);
        current = { ...current, username: saved };
        setProfile(current);
        setUsernameText(saved);
      }
      if (nameDirty) {
        await saveDisplayName(sb, current.id, trimmed);
        current = { ...current, displayName: trimmed };
        setProfile(current);
        setName(trimmed);
      }
    } catch (e) {
      setNameError(messageOf(e, "Couldn’t save your profile."));
    }
    setSaving(false);
  }

  /** The chosen file is squared and shrunk like the iPhone's, uploaded, and shown at once. */
  async function choosePhoto(file: File) {
    if (!profile) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const sb = client ?? getSupabase();
      const jpeg = await prepareAvatar(file);
      const path = await setAvatar(sb, profile, jpeg);
      setProfile({ ...profile, avatarPath: path });
      setPhoto(await avatarUrl(sb, path));
    } catch (e) {
      setPhotoError(messageOf(e, "Couldn’t change your photo."));
    }
    setPhotoBusy(false);
  }

  async function removePhoto() {
    if (!profile) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      await removeAvatar(client ?? getSupabase(), profile);
      setProfile({ ...profile, avatarPath: null });
      setPhoto(null);
    } catch (e) {
      setPhotoError(messageOf(e, "Couldn’t remove your photo."));
    }
    setPhotoBusy(false);
  }

  async function leave() {
    setLeaving(true);
    setAccountError(null);
    try {
      await signOut(client ?? getSupabase());
      onSignedOut?.();
    } catch (e) {
      setAccountError(messageOf(e, "Couldn’t sign out."));
      setLeaving(false);
    }
  }

  async function deleteAccount() {
    await deleteMyAccount(client ?? getSupabase());
    onSignedOut?.();
  }

  const shownName = profile?.displayName ?? "";
  return (
    <section className="coach-page pf-page">
      <h1>Profile</h1>
      {loadError && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{loadError}</p>
          <button type="button" className="cal-text-button" onClick={() => void load()}>Try again</button>
        </div>
      )}
      {!profile && !loadError && <p className="cal-note" aria-busy="true">Loading…</p>}
      {profile && (
        <>
          <div className="pf-identity">
            {photo ? (
              <img className="pf-photo" src={photo} alt="Your profile picture" />
            ) : (
              <span className="pf-photo pf-initial" aria-hidden="true">{(shownName || "?").slice(0, 1).toUpperCase()}</span>
            )}
            <p className="pf-name">{shownName}</p>
            <p className="pf-sub">{clubName ? `Coach · ${clubName}` : "Coach"}</p>
            <div className="pf-photo-buttons">
              <button type="button" className="cal-pill-button" disabled={photoBusy} onClick={() => fileInput.current?.click()}>
                {photoBusy ? "Saving photo…" : "Change photo"}
              </button>
              {profile.avatarPath && (
                <button type="button" className="cal-pill-button pf-destructive" disabled={photoBusy} onClick={() => void removePhoto()}>
                  Remove photo
                </button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="coach-visually-hidden"
              aria-label="Choose a profile picture"
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void choosePhoto(file);
              }}
            />
            {photoError && <p className="cal-error" role="alert">{photoError}</p>}
          </div>

          <h2 className="pe-heading">Edit profile</h2>
          <div className="cm-card">
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={nameId}>Name</label>
              <span className="grouped-row-value">
                <input id={nameId} className="grouped-input" type="text" placeholder="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={usernameId}>Username</label>
              <span className="grouped-row-value">
                <span aria-hidden="true">@</span>
                <input id={usernameId} className="grouped-input" type="text" placeholder="username" autoComplete="username" autoCapitalize="none" spellCheck={false} aria-describedby={usernameNote ? `${usernameId}-note` : undefined} value={username} onChange={(e) => setUsernameText(e.target.value)} />
              </span>
            </div>
            <div className="grouped-row">
              <span className="grouped-row-label">Club</span>
              <span className="grouped-row-value">{clubName ?? ""}</span>
            </div>
          </div>
          <div className="pf-save-row">
            <button type="button" className="cal-pill-button d-primary" disabled={!canSave} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</button>
          </div>
          {usernameNote && <p id={`${usernameId}-note`} className={free === true && !usernameIssue ? "cd-success" : "cal-error"}>{usernameNote}</p>}
          {nameError && <p className="cal-error" role="alert">{nameError}</p>}

          {clubName && (
            <>
              <h2 className="pe-heading">Help</h2>
              <div className="cm-card">
                {/* The first-time tour (decision 137): This week shows it at once. */}
                <button type="button" className="cm-card-button" onClick={() => requestReplay("coach")}>Show the tour again</button>
              </div>
            </>
          )}

          <h2 className="pe-heading">Account</h2>
          <div className="cm-card">
            <button type="button" className="cm-card-button" disabled={leaving} onClick={() => void leave()}>{leaving ? "Logging out…" : "Sign out"}</button>
            <button type="button" className="cm-card-button cm-card-destructive" disabled={leaving} onClick={() => setDeleting(true)}>Delete account</button>
          </div>
          {accountError && <p className="cal-error" role="alert">{accountError}</p>}
        </>
      )}
      {deleting && <DeleteAccountDialog onDelete={deleteAccount} onClose={() => setDeleting(false)} />}
    </section>
  );
}
