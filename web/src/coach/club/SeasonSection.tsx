import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import { deleteTerm, loadTerms, saveTerm, loadWeekStart, setWeekStart } from "../calendar/calendarService";
import { addDays, dayText, parseDay } from "../rules/calendarRules";
import type { WeekStart } from "../rules/calendarTypes";
import { announce } from "../shared/announce";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { AvailabilityDayCard } from "./AvailabilityDayCard";

/** One term as the editor holds it: `termId` is null until it has been saved (TermsEditorView.Draft). */
interface Draft {
  key: string;
  termId: string | null;
  name: string;
  startsOn: string;
  endsOn: string;
}

const WEEK_STARTS: { id: WeekStart; label: string }[] = [
  { id: "monday", label: "Monday" },
  { id: "sunday", label: "Sunday" },
];

const message = (e: unknown) => (e instanceof Error ? e.message : "");
const same = (a: Draft[], b: Draft[]) =>
  a.length === b.length && a.every((d, i) => d.key === b[i].key && d.termId === b[i].termId && d.name === b[i].name && d.startsOn === b[i].startsOn && d.endsOn === b[i].endsOn);

/** What stops a Save: the first problem found, as TermsEditorView.problem. */
function problemOf(drafts: Draft[]): string | null {
  if (drafts.some((d) => d.name.trim() === "")) return "Give every term a name.";
  if (drafts.some((d) => d.endsOn < d.startsOn)) return "A term has to end on or after its first day.";
  return null;
}

/** Week starts on (SettingsView): the club's first day of the week, saved as soon as it's picked. */
function WeekStartCard({ clubId, clubName, client }: { clubId: string; clubName: string | null; client?: SupabaseClient }) {
  const [day, setDay] = useState<WeekStart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true;
    setError(null);
    loadWeekStart(client ?? getSupabase(), clubId).then(
      (d) => current && setDay(d),
      (e) => current && setError(`Couldn’t load the week start. ${message(e)}`.trim()),
    );
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);

  const pick = async (next: WeekStart) => {
    if (day === null || day === next || saving) return;
    const before = day;
    setDay(next);
    setSaving(true);
    try {
      await setWeekStart(client ?? getSupabase(), next);
      setError(null);
    } catch (e) {
      setDay(before);
      setError(`Couldn’t change the week start. ${message(e)}`.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pe-group">
      <h2 className="pe-heading">Week starts on</h2>
      <GroupedCard>
        <div className="pe-segments" role="radiogroup" aria-label="Week starts on">
          {WEEK_STARTS.map((w) => (
            <button key={w.id} type="button" role="radio" aria-checked={day === w.id} disabled={day === null || saving} className="pe-segment" onClick={() => void pick(w.id)}>
              {w.label}
            </button>
          ))}
        </div>
      </GroupedCard>
      <p className="form-notice">For all of {clubName ?? "your club"}: calendars, availability and weekly totals.</p>
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          {day === null && <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>}
        </div>
      )}
    </div>
  );
}

/** Club → Season: term dates (TermsEditorView; decision 39) and Week starts on. Each term has a name, first and last day;
 * Add a term, change one, or Delete term; Save sends what changed. */
export function SeasonSection({ clubId, clubName = null, client }: { clubId: string; clubName?: string | null; client?: SupabaseClient }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saved, setSaved] = useState<Draft[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const counter = useRef(0);
  const newKey = () => `new-${++counter.current}`;

  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true;
    setLoaded(false);
    setError(null);
    (async () => {
      try {
        const terms = await loadTerms(client ?? getSupabase(), clubId);
        if (!current) return;
        const loadedDrafts = terms.map((t): Draft => ({ key: t.id, termId: t.id, name: t.name, startsOn: t.startsOn, endsOn: t.endsOn }));
        setDrafts(loadedDrafts);
        setSaved(loadedDrafts);
        setLoaded(true);
      } catch (e) {
        if (current) setError(`Couldn’t load the terms. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);

  const problem = problemOf(drafts);
  const dirty = loaded && !same(drafts, saved);
  useUnsavedGuard(dirty);

  const change = (key: string, patch: Partial<Draft>) => {
    setNotice(null);
    setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  };

  const add = () => {
    setNotice(null);
    // Starts the day after the last term ends, or today; ten weeks long.
    const last = drafts[drafts.length - 1];
    const start = (last && parseDay(last.endsOn) && addDays(parseDay(last.endsOn)!, 1)) || new Date();
    const first = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    setDrafts([...drafts, { key: newKey(), termId: null, name: "", startsOn: dayText(first), endsOn: dayText(addDays(first, 70)) }]);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    const supabase = client ?? getSupabase();
    // Terms done so far stay done if a later one fails, so a second Save doesn't repeat them.
    let nowSaved = [...saved];
    let nowDrafts = [...drafts];
    try {
      const kept = new Set(drafts.map((d) => d.termId).filter((t): t is string => t !== null));
      for (const old of saved) {
        if (old.termId !== null && !kept.has(old.termId)) {
          await deleteTerm(supabase, old.termId);
          nowSaved = nowSaved.filter((s) => s.key !== old.key);
        }
      }
      for (const draft of drafts) {
        const before = saved.find((s) => s.key === draft.key);
        if (before && before.name === draft.name && before.startsOn === draft.startsOn && before.endsOn === draft.endsOn) continue;
        const id = await saveTerm(supabase, draft.termId, draft.name, parseDay(draft.startsOn)!, parseDay(draft.endsOn)!);
        const done: Draft = { ...draft, termId: id };
        nowDrafts = nowDrafts.map((d) => (d.key === draft.key ? done : d));
        nowSaved = before ? nowSaved.map((s) => (s.key === draft.key ? done : s)) : [...nowSaved, done];
      }
      setNotice("Saved.");
      announce("Saved.");
    } catch (e) {
      setError(`Couldn’t save the terms. ${message(e)}`.trim());
    } finally {
      setSaved(nowSaved);
      setDrafts(nowDrafts);
      setSaving(false);
    }
  };

  return (
    <div className="season">
      <div className="pe-head">
        <h2 className="season-title">Term dates</h2>
        <button type="button" className="pe-save" disabled={!loaded || problem !== null || saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      <p className="cal-note">Attendance’s This term counts from the first day of the term holding today.</p>
      <fieldset className="pe-fieldset" disabled={saving}>
      {drafts.map((d) => (
        <div key={d.key} className="pe-group">
          <GroupedCard>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`term-name-${d.key}`}>Term</label>
              <span className="grouped-row-value">
                <input id={`term-name-${d.key}`} className="grouped-input" type="text" placeholder="Autumn" value={d.name} onChange={(e) => change(d.key, { name: e.target.value })} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`term-first-${d.key}`}>First day</label>
              <span className="grouped-row-value">
                <input id={`term-first-${d.key}`} className="grouped-input num" type="date" value={d.startsOn} onChange={(e) => e.target.value && change(d.key, { startsOn: e.target.value })} />
              </span>
            </div>
            <div className="grouped-row">
              <label className="grouped-row-label" htmlFor={`term-last-${d.key}`}>Last day</label>
              <span className="grouped-row-value">
                <input id={`term-last-${d.key}`} className="grouped-input num" type="date" value={d.endsOn} onChange={(e) => e.target.value && change(d.key, { endsOn: e.target.value })} />
              </span>
            </div>
            <button type="button" className="grouped-button form-link-destructive" aria-label={`Delete term ${d.name || "without a name"}`}
              onClick={() => { setNotice(null); setDrafts(drafts.filter((x) => x.key !== d.key)); }}>
              <span className="grouped-row"><span className="grouped-row-label">Delete term</span></span>
            </button>
          </GroupedCard>
        </div>
      ))}
      <div className="pe-group">
        <GroupedCard>
          <button type="button" className="pe-add" disabled={!loaded} onClick={add}>Add a term</button>
        </GroupedCard>
      </div>
      </fieldset>
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          {!loaded && <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>}
        </div>
      )}
      {problem && <p className="form-error" role="alert">{problem}</p>}
      {notice && <p className="form-notice">{notice}</p>}
      <WeekStartCard clubId={clubId} clubName={clubName} client={client} />
      <AvailabilityDayCard clubId={clubId} client={client} />
    </div>
  );
}
