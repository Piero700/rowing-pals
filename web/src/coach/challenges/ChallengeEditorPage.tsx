import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { deleteChallenge, loadChallenge, saveChallenge } from "../club/challengeService";
import { loadSquads, type ClubSquad } from "../club/clubService";
import { challengeKinds, kindExplanation, kindLabel, problem, type ChallengeKind } from "../rules/challengeRules";
import { addDays, dayText } from "../rules/calendarRules";
import { kilometres, metres } from "../rules/challengeText";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { useVersion } from "../version/VersionContext";
import { leave } from "./leave";

const PLACEHOLDERS: Record<ChallengeKind, string> = { target: "100km in November", club_total: "2,000km as a club this term", squads: "Squad battle: Michaelmas" };
const message = (e: unknown) => (e instanceof Error ? e.message : "");

interface Form {
  kind: ChallengeKind;
  title: string;
  /** Whole metres as typed. */
  target: string;
  squadIds: string[];
  startsOn: string;
  endsOn: string;
}

/** New challenge, or one to change (ChallengeEditorView, decision 91): Kind, Name, the metres to aim for or the squads,
 * Starts and Ends, then Set or Save; editing adds Delete. Every rower in the club is in it. `challengeId` is null for a new
 * one; the page passes it in. */
export function ChallengeEditorPage({ clubId, challengeId, client, now }: { clubId: string; challengeId: string | null; client?: SupabaseClient; now?: Date }) {
  const navigate = useNavigate();
  // The New version styles these pages as dense sub-pages; the Old version keeps its classes.
  const isNewVersion = useVersion().version === "new";
  const sub = isNewVersion ? " d-sub-page" : "";
  const isNew = challengeId === null;
  const [form, setForm] = useState<Form | null>(null);
  const [initial, setInitial] = useState("");
  const [squads, setSquads] = useState<ClubSquad[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [finished, setFinished] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    const token = ++latest.current;
    setLoadError(null);
    (async () => {
      const sb = client ?? getSupabase();
      // The squads are extra: without them a squad challenge says it needs two.
      const list = await loadSquads(sb, clubId).catch((): ClubSquad[] => []);
      let fresh: Form;
      if (challengeId === null) {
        const today = now ?? new Date();
        fresh = { kind: "target", title: "", target: "", squadIds: [], startsOn: dayText(today), endsOn: dayText(addDays(today, 29)) };
      } else {
        const c = await loadChallenge(sb, challengeId);
        fresh = { kind: c.kind, title: c.title, target: c.targetM === null ? "" : String(c.targetM), squadIds: c.squadIds, startsOn: c.startsOn, endsOn: c.endsOn };
      }
      if (token !== latest.current) return;
      setSquads(list);
      setForm(fresh);
      setInitial(JSON.stringify(fresh));
    })().catch((e) => {
      if (token === latest.current) setLoadError(`Couldn’t load the challenge. ${message(e)}`.trim());
    });
    return () => {
      latest.current++;
    };
  }, [client, clubId, challengeId, now, tries]);

  useUnsavedGuard(form !== null && !finished && JSON.stringify(form) !== initial);

  if (!form) {
    return (
      <section className={`coach-page pe-page${sub}`}>
        <div className="pe-head"><h1>{isNew ? "New challenge" : "Challenge"}</h1></div>
        {loadError ? (
          <div className="cal-error-row">
            <p className="form-error" role="alert">{loadError}</p>
            <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
          </div>
        ) : <p className="cal-note" aria-busy="true">Loading…</p>}
      </section>
    );
  }

  const change = (patch: Partial<Form>) => setForm((f) => {
    if (!f) return f;
    const next = { ...f, ...patch };
    // The last day never falls before the first.
    if (next.endsOn < next.startsOn) next.endsOn = next.startsOn;
    return next;
  });
  const targetM = form.target === "" ? null : parseInt(form.target, 10);
  // Only squads the club still has count.
  const chosen = squads.filter((s) => form.squadIds.includes(s.id)).map((s) => s.id);
  const stopper = problem({ kind: form.kind, title: form.title, targetM, squadIds: chosen, squadCount: squads.length, startsOn: form.startsOn, endsOn: form.endsOn });

  async function save() {
    if (stopper !== null || !form) return;
    setBusy(true);
    setError(null);
    try {
      const id = await saveChallenge(client ?? getSupabase(), challengeId, { kind: form.kind, title: form.title, targetM, squadIds: chosen, startsOn: form.startsOn, endsOn: form.endsOn });
      flushSync(() => setFinished(true));
      navigate(`/challenges/${id}`, { replace: true });
    } catch (e) {
      setError(`Couldn’t save the challenge. ${message(e)}`.trim());
      setBusy(false);
    }
  }

  async function remove() {
    setAsking(false);
    if (challengeId === null) return;
    setBusy(true);
    setError(null);
    try {
      await deleteChallenge(client ?? getSupabase(), challengeId);
      flushSync(() => setFinished(true));
      // The editor took the place of the challenge's own page in the history, so going back lands on the list it came from
      // and the deleted challenge is in no page to return to.
      leave(navigate);
    } catch (e) {
      setError(`Couldn’t delete the challenge. ${message(e)}`.trim());
      setBusy(false);
    }
  }

  const toggleSquad = (id: string) => change({ squadIds: form.squadIds.includes(id) ? form.squadIds.filter((s) => s !== id) : [...form.squadIds, id] });

  return (
    <section className={`coach-page pe-page${sub}`}>
      <div className="pe-head">
        <h1>{isNew ? "New challenge" : "Challenge"}</h1>
        <button type="button" className={isNewVersion ? "pe-save d-primary" : "pe-save"} disabled={busy || stopper !== null} onClick={() => void save()}>{isNew ? "Set" : "Save"}</button>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Kind">
            <select className="grouped-input" aria-label="Kind" value={form.kind} onChange={(e) => change({ kind: e.target.value as ChallengeKind })}>
              {challengeKinds.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
            </select>
          </GroupedRow>
          <GroupedRow label="Name">
            <input className="grouped-input" aria-label="Name" placeholder={PLACEHOLDERS[form.kind]} value={form.title} onChange={(e) => change({ title: e.target.value })} />
          </GroupedRow>
          {form.kind !== "squads" && (
            <GroupedRow label={form.kind === "target" ? "Metres each" : "Metres together"}>
              <input className="grouped-input num" type="text" inputMode="numeric" autoComplete="off" aria-label={form.kind === "target" ? "Metres each" : "Metres together"}
                placeholder={form.kind === "target" ? "100000" : "2000000"} value={form.target}
                onChange={(e) => change({ target: e.target.value.replace(/\D/g, "").slice(0, 9) })} />
              <span className="cd-unit">m</span>
            </GroupedRow>
          )}
        </GroupedCard>
        <p className="form-notice">{`${kindExplanation(form.kind)} Erg metres on the leaderboards count, as in Rankings.`}</p>
        {form.kind !== "squads" && targetM !== null && targetM > 0 && <p className="form-notice num">{`That’s ${metres(targetM)} (${kilometres(targetM)}).`}</p>}
      </div>

      {form.kind === "squads" && (
        <div className="pe-group">
          <h3 className="pe-heading">Squads</h3>
          {squads.length === 0 ? <p className="cm-empty">Your club has no squads yet.</p> : (
            <ul className="cm-list">
              {squads.map((s) => (
                <li key={s.id}>
                  <label className="cm-row cm-pick">
                    <span className="cm-who">
                      <span className="cm-name">{s.name}</span>
                      <span className="cm-detail num">{`${s.memberIds.length} rower${s.memberIds.length === 1 ? "" : "s"}`}</span>
                    </span>
                    <input type="checkbox" aria-label={s.name} checked={form.squadIds.includes(s.id)} onChange={() => toggleSquad(s.id)} />
                  </label>
                </li>
              ))}
            </ul>
          )}
          <p className="form-notice">{squads.length === 0 ? "Coaches, the owner and co-owners make them in Squads." : "Ranked on metres per rower, so a bigger squad doesn’t win by size. Someone in two of them counts for both."}</p>
        </div>
      )}

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Starts">
            <input className="grouped-input num" type="date" aria-label="Starts" value={form.startsOn} onChange={(e) => e.target.value && change({ startsOn: e.target.value })} />
          </GroupedRow>
          <GroupedRow label="Ends">
            <input className="grouped-input num" type="date" aria-label="Ends" min={form.startsOn} value={form.endsOn} onChange={(e) => e.target.value && change({ endsOn: e.target.value })} />
          </GroupedRow>
        </GroupedCard>
        <p className="form-notice">Both days count. Every rower in your club is in it; it shows in Rankings and on their Feed while it’s on.</p>
      </div>

      {stopper && form.title !== "" && <p className="form-error" role="alert">{stopper}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="pe-group">
        {!isNew && (
          <GroupedCard>
            <button type="button" className="grouped-button form-link-destructive" disabled={busy} onClick={() => setAsking(true)}>
              <div className="grouped-row pe-centred"><span className="grouped-row-label">Delete challenge</span></div>
            </button>
          </GroupedCard>
        )}
        <p className="form-notice">Coaches, the owner, co-owners and admins can set, change and delete challenges.</p>
      </div>

      {asking && (
        <SeriesChoice title="Delete this challenge?" message="It goes from Rankings and every Feed. Nobody’s metres change."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]} dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </section>
  );
}
