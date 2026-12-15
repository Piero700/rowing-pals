import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import {
  ANNOUNCEMENT_DURATIONS, durationLabel, expiry, expiryText, fromLocalInput, postedLine, problem, toLocalInput,
  type Announcement, type AnnouncementDuration,
} from "../rules/announcementRules";
import { loadMembers, loadSquads } from "../calendar/calendarService";
import type { Squad } from "../calendar/calendarTypes";
import { Segments } from "../calendar/PlanItemForms";
import { loadMyClubRole } from "../club/clubService";
import { LoadError } from "../shared/LoadError";
import { SaveArea } from "../calendar/NotifySummaryCard";
import { announcementNotifySummary } from "../calendar/notifySummary";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { deleteAnnouncement, loadAnnouncement, loadAuthorNames, postAnnouncement, updateAnnouncement } from "./announcementService";
import { useNow } from "./useNow";

const DAY_MS = 24 * 60 * 60 * 1000;
const message = (e: unknown) => (e instanceof Error ? e.message : "");

interface FormState {
  heading: string;
  message: string;
  duration: AnnouncementDuration;
  until: Date;
  sendsAlert: boolean;
  audience: "club" | "squads";
  squadIds: string[];
}

const AUDIENCES: { value: FormState["audience"]; label: string }[] = [{ value: "club", label: "Whole club" }, { value: "squads", label: "Squads" }];

const snapshot = (s: FormState) => JSON.stringify([s.heading, s.message, s.duration, s.until.getTime(), s.sendsAlert, s.audience, [...s.squadIds].sort()]);

/** New announcement or edit one (AnnouncementEditorView; decision 75): Heading (all rowers see until they tap it), The
 * details, Who for (the whole club or squads; decision 130), On the Feed for 24 hours · 3 days · 1 week · Until…, Send an alert (new only), and Post or Save; editing adds
 * Delete, which asks first. An edit never alerts the rowers again, as on the iPhone. `announcementId` is null for a new
 * one; the page passes it in and keys the editor by it. */
export function AnnouncementEditor(
  { clubId, announcementId, onDone, client, now: fixedNow }:
  { clubId: string; announcementId: string | null; onDone: () => void; client?: SupabaseClient; now?: Date },
) {
  const isNew = announcementId === null;
  const now = useNow(fixedNow);
  // The club's rowing members but the coach themself: who it reaches. Extra: without them there is no count.
  const [rowers, setRowers] = useState<string[] | null>(null);
  const [squads, setSquads] = useState<Squad[] | null>(null);
  const [squadsError, setSquadsError] = useState<string | null>(null);
  const [squadTries, setSquadTries] = useState(0);
  const supabase = () => client ?? getSupabase();

  const [state, setState] = useState<FormState | null>(null);
  const [initial, setInitial] = useState("");
  const [existing, setExisting] = useState<Announcement | null>(null);
  const [author, setAuthor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [finished, setFinished] = useState(false);

  // Only the latest load applies: a slower answer from an earlier try is dropped.
  useEffect(() => {
    let current = true;
    setLoadError(null);
    if (announcementId === null) {
      const fresh: FormState = { heading: "", message: "", duration: "day", until: new Date((fixedNow ?? new Date()).getTime() + DAY_MS), sendsAlert: true, audience: "club", squadIds: [] };
      setState(fresh);
      setInitial(snapshot(fresh));
      return;
    }
    setState(null);
    (async () => {
      try {
        const db = supabase();
        const a = await loadAnnouncement(db, announcementId);
        // The author's name is extra: without it the line still reads.
        const names = a.createdBy ? await loadAuthorNames(db, [a.createdBy]).catch(() => ({} as Record<string, string>)) : {};
        if (!current) return;
        // An existing one keeps its own end until the coach picks another.
        const loaded: FormState = { heading: a.heading, message: a.message ?? "", duration: "custom", until: a.expiresAt, sendsAlert: false, audience: a.audience, squadIds: a.squads.map((s) => s.id) };
        setExisting(a);
        setAuthor(a.createdBy ? names[a.createdBy] ?? null : null);
        setState(loaded);
        setInitial(snapshot(loaded));
      } catch (e) {
        if (current) setLoadError(`Couldn’t load the announcement. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, announcementId, tries]);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const db = client ?? getSupabase();
        const [members, me] = await Promise.all([loadMembers(db, clubId), loadMyClubRole(db)]);
        if (current) setRowers(members.map((m) => m.id).filter((id) => id !== me?.id));
      } catch {
        if (current) setRowers(null);
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId]);

  useEffect(() => {
    let current = true;
    setSquadsError(null);
    (async () => {
      try {
        const found = await loadSquads(client ?? getSupabase(), clubId);
        if (current) setSquads(found);
      } catch (e) {
        if (current) setSquadsError(message(e));
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, squadTries]);

  const dirty = state !== null && !finished && snapshot(state) !== initial;
  useUnsavedGuard(dirty);

  // Back to the list once saved. Waiting for the render that clears `dirty` keeps the leave guard quiet.
  useEffect(() => {
    if (finished) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const title = isNew ? "New announcement" : "Announcement";
  if (!state) {
    return (
      <section className="coach-page pe-page d-sub-page">
        <h1>{title}</h1>
        {loadError ? (
          <>
            <p className="form-error" role="alert">{loadError}</p>
            <button type="button" className="form-button" onClick={() => setTries((n) => n + 1)}>Try again</button>
          </>
        ) : <p className="form-notice" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const change = (patch: Partial<FormState>) => setState({ ...state, ...patch });
  // From now for a quick pick, or the chosen day and time.
  const expiresAt = expiry(now, state.duration, state.until);
  const noSquad = state.audience === "squads" && state.squadIds.length === 0;
  const stopper = problem(state.heading, expiresAt, now) ?? (noSquad ? "Choose at least one squad." : null);
  const chosen = state.audience === "club" ? [] : (squads ?? []).filter((s) => state.squadIds.includes(s.id));
  const reached = rowers?.filter((id) => state.audience === "club" || chosen.some((s) => s.memberIds.includes(id))).length ?? null;
  const summary = reached === null || noSquad || (state.audience === "squads" && squads === null) ? null
    : announcementNotifySummary({ alert: isNew && state.sendsAlert, rowers: reached, squadNames: chosen.map((s) => s.name) });

  async function save() {
    if (!state) return;
    // The quick picks run from the moment of saving, as on the iPhone.
    const moment = new Date();
    const when = expiry(moment, state.duration, state.until);
    if (problem(state.heading, when, moment) || noSquad) return;
    setBusy(true);
    setError(null);
    try {
      const draft = { heading: state.heading, message: state.message, expiresAt: when, squadIds: state.audience === "squads" ? state.squadIds : [] };
      if (announcementId === null) await postAnnouncement(supabase(), draft, state.sendsAlert);
      else await updateAnnouncement(supabase(), announcementId, draft);
      setFinished(true);
    } catch (e) {
      setError(`Couldn’t save the announcement. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setAsking(false);
    if (announcementId === null) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAnnouncement(supabase(), announcementId);
      setFinished(true);
    } catch (e) {
      setError(`Couldn’t delete the announcement. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="coach-page pe-page d-sub-page">
      <div className="pe-head">
        <h1>{title}</h1>
        <SaveArea summary={summary}>
          <button type="button" className="pe-save" disabled={busy || stopper !== null} onClick={() => void save()}>{isNew ? "Post" : "Save"}</button>
        </SaveArea>
      </div>
      {existing && <p className="form-notice num">{postedLine(existing, author, now)}</p>}

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Heading">
            <input className="grouped-input" aria-label="Heading" placeholder="Kit order closes Friday" value={state.heading}
              onChange={(e) => change({ heading: e.target.value })} />
          </GroupedRow>
          <div className="ev-note-row">
            <textarea className="grouped-field ev-note" aria-label="The details" placeholder="The details" rows={3} value={state.message}
              onChange={(e) => change({ message: e.target.value })} />
          </div>
        </GroupedCard>
        <p className="form-notice">The heading is all rowers see on their Feed until they open it.</p>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Who for"><span>{state.audience === "club" ? "Whole club" : chosen.map((s) => s.name).join(", ") || "Choose squads"}</span></GroupedRow>
          <Segments label="Who for" value={state.audience} options={AUDIENCES} onChange={(audience) => change({ audience })} />
          {state.audience === "squads" && squads && (
            <div className="pe-chips" role="group" aria-label="Squads">
              {squads.map((s) => (
                <button key={s.id} type="button" className="pe-chip" aria-pressed={state.squadIds.includes(s.id)}
                  onClick={() => change({ squadIds: state.squadIds.includes(s.id) ? state.squadIds.filter((id) => id !== s.id) : [...state.squadIds, s.id] })}>{s.name}</button>
              ))}
              {squads.length === 0 && <p className="form-notice">Your club has no squads yet. Make them on the Club page.</p>}
            </div>
          )}
        </GroupedCard>
        {state.audience === "squads" && squadsError !== null && <LoadError what="your squads" detail={squadsError} onRetry={() => setSquadTries((n) => n + 1)} />}
        {state.audience === "squads" && squads === null && squadsError === null && <p className="form-notice" aria-busy="true">Loading squads…</p>}
        <p className="form-notice">{state.audience === "club" ? "Everyone in your club sees it." : "Only the rowers in these squads see it, and your club’s coaches."}</p>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="On the Feed for">
            <select className="grouped-input" aria-label="On the Feed for" value={state.duration}
              onChange={(e) => change({ duration: e.target.value as AnnouncementDuration })}>
              {ANNOUNCEMENT_DURATIONS.map((d) => <option key={d} value={d}>{durationLabel(d)}</option>)}
            </select>
          </GroupedRow>
          {state.duration === "custom" && (
            <GroupedRow label="Until">
              <input className="grouped-input num" type="datetime-local" aria-label="Until" min={toLocalInput(now)} value={toLocalInput(state.until)}
                onChange={(e) => {
                  const moment = fromLocalInput(e.target.value);
                  if (moment) change({ until: moment });
                }} />
            </GroupedRow>
          )}
        </GroupedCard>
        <p className="form-notice num">{expiryText(expiresAt)} It stays in the Calendar.</p>
      </div>

      {isNew && (
        <div className="pe-group">
          <GroupedCard>
            <GroupedRow label="Send an alert">
              <input className="pe-toggle" type="checkbox" aria-label="Send an alert" checked={state.sendsAlert}
                onChange={(e) => change({ sendsAlert: e.target.checked })} />
            </GroupedRow>
          </GroupedCard>
          <p className="form-notice">{`Rowers also get “New announcement: ${state.heading === "" ? "…" : state.heading}”. It shows on the Feed in the iPhone app.`}</p>
        </div>
      )}

      {stopper && state.heading !== "" && <p className="form-error" role="alert">{stopper}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {!isNew && (
        <div className="pe-group">
          <GroupedCard>
            <button type="button" className="grouped-button form-link-destructive" disabled={busy} onClick={() => setAsking(true)}>
              <div className="grouped-row pe-centred"><span className="grouped-row-label">Delete announcement</span></div>
            </button>
          </GroupedCard>
          <p className="form-notice">Coaches, the owner and co-owners can edit or delete it.</p>
        </div>
      )}

      {asking && (
        <SeriesChoice title="Delete this announcement?" message="It comes off every rower’s Feed straight away."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </section>
  );
}
