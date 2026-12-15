import { announce } from "../shared/announce";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import { dayLabel, time } from "../rules/calendarRules";
import type { RegisterMark } from "../rules/calendarTypes";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { useWide } from "../shell/useWide";
import { links } from "./calendarLinks";
import { loadRegister, setMarks } from "./calendarService";
import type { RegisterData } from "./calendarTypes";
import { MARK_LABEL, MARK_ORDER, buildRegister, changesToSave, count, sameMarks } from "./registerModel";
import { RegisterRow } from "./RegisterRow";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Take the register (RegisterView; decision 39): the practice with its Present, Late, Absent and Excused counts, then
 * everyone it's for with what they said and did and four buttons. Save register stays at the foot of the window. */
export function RegisterPage({ client }: { client?: SupabaseClient }) {
  const { id = "" } = useParams();
  const wide = useWide();
  const navigate = useNavigate();
  const [data, setData] = useState<RegisterData | null>(null);
  const [marks, setMarkState] = useState<Record<string, RegisterMark>>({});
  // What Save compares with, and what the coach's edits are measured from (the register as loaded, or as last saved).
  const [saved, setSaved] = useState<Record<string, RegisterMark>>({});
  const [untouched, setUntouched] = useState<Record<string, RegisterMark>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [tries, setTries] = useState(0);

  // Only the load for the practice on show applies: a slower answer for another one is dropped.
  useEffect(() => {
    let current = true;
    setData(null);
    setError(null);
    (async () => {
      try {
        const loaded = await loadRegister(client ?? getSupabase(), id);
        if (!current) return;
        const built = buildRegister(loaded);
        setData(loaded);
        setMarkState(built.starting);
        setSaved(built.saved);
        setUntouched(built.starting);
      } catch (e) {
        if (current) setError(`Couldn’t load the register. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, id, tries]);

  const register = useMemo(() => (data ? buildRegister(data) : null), [data]);
  const dirty = !done && register !== null && !sameMarks(marks, untouched);
  useUnsavedGuard(dirty);

  // Moving on after a save waits for the guard to see the register as saved.
  const practice = data?.practice ?? null;
  useEffect(() => {
    if (done && practice) navigate(links.day(practice.startsAt));
  }, [done, practice, navigate]);

  const save = async () => {
    if (!register || !practice) return;
    setSaving(true);
    setError(null);
    try {
      const changes = changesToSave(register.rows, marks, saved);
      if (Object.keys(changes).length > 0) await setMarks(client ?? getSupabase(), practice.id, changes);
      setSaved(marks);
      setUntouched(marks);
      announce("Register saved.");
      setDone(true);
    } catch (e) {
      setError(`Couldn’t save the register. ${message(e)}`.trim());
    } finally {
      setSaving(false);
    }
  };

  const when = practice
    ? [dayLabel(practice.startsAt), `${time(practice.startsAt)}–${time(practice.endsAt)}`, ...(practice.place ? [practice.place] : [])].join(" · ")
    : "";

  return (
    <section className="coach-page reg-page">
      <div className="pe-head">
        <Link className="pe-back" to={practice ? links.day(practice.startsAt) : "/calendar"}>Calendar</Link>
        <h1>Register</h1>
      </div>
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          {!register && <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>}
        </div>
      )}
      {!data && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {data && register && practice && (
        <>
          <GroupedCard>
            <div className="reg-summary">
              <div className="reg-summary-head">
                <h2 className="reg-title">{practice.title ?? "Session"}</h2>
                <span className="av-cox">{register.squadText}</span>
              </div>
              <p className="cal-note num">{when}</p>
              <div className="reg-counts">
                {MARK_ORDER.map((m) => (
                  <div key={m} className="reg-count" aria-label={`${count(register.rows, marks, m)} ${MARK_LABEL[m].toLowerCase()}`}>
                    <span className="reg-count-value num">{count(register.rows, marks, m)}</span>
                    <span className="reg-count-label">{MARK_LABEL[m].toLowerCase()}</span>
                  </div>
                ))}
              </div>
            </div>
          </GroupedCard>
          <p className="cal-note">“Suggested” ticks come from erg posts made today: check them before saving. Your mark always counts over the rower’s own answer.</p>
          <h2 className="pe-heading num">{register.squadText} · {register.rows.length}</h2>
          {register.rows.length === 0 ? (
            <p className="cal-note">Nobody is in the squads this session is for.</p>
          ) : (
            <ul className={wide ? "reg-rows reg-rows-wide" : "reg-rows"}>
              {register.rows.map((row) => (
                <RegisterRow key={row.member.id} row={row} mark={marks[row.member.id]}
                  onMark={(m) => setMarkState((prev) => ({ ...prev, [row.member.id]: m }))} />
              ))}
            </ul>
          )}
          <div className="reg-savebar">
            <button type="button" className="reg-save" disabled={saving || register.rows.length === 0} onClick={save}>
              {saving ? "Saving…" : "Save register"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
