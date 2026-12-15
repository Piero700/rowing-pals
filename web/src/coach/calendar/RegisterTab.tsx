import { announce } from "../shared/announce";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import type { AttendanceMark, RegisterMark } from "../rules/calendarTypes";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { useWide } from "../shell/useWide";
import { loadRegister, setMarks } from "./calendarService";
import type { RegisterData } from "./calendarTypes";
import { MARK_LABEL, MARK_ORDER, buildRegister, changesToSave, count, sameMarks } from "./registerModel";
import { RegisterRow } from "./RegisterRow";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Take the register (RegisterView; decision 39): the practice with its Present, Late, Absent and Excused counts, then
 * everyone it's for with what they said and did and four buttons. Save register stays at the foot of the window. It is the
 * Register tab of the session's page (decision 130), which stays open after a save. */
export function RegisterTab({ practiceId: id, client, onSaved }: { practiceId: string; client?: SupabaseClient; onSaved?: () => void }) {
  const wide = useWide();
  const [data, setData] = useState<RegisterData | null>(null);
  const [marks, setMarkState] = useState<Record<string, RegisterMark>>({});
  // What Save compares with, and what the coach's edits are measured from (the register as loaded, or as last saved).
  const [saved, setSaved] = useState<Record<string, RegisterMark>>({});
  const [untouched, setUntouched] = useState<Record<string, RegisterMark>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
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
  const dirty = register !== null && !sameMarks(marks, untouched);
  useUnsavedGuard(dirty);

  const practice = data?.practice ?? null;

  const save = async () => {
    if (!data || !register || !practice) return;
    setSaving(true);
    setError(null);
    try {
      const changes = changesToSave(register.rows, marks, saved);
      if (Object.keys(changes).length > 0) await setMarks(client ?? getSupabase(), practice.id, changes);
      setSaved(marks);
      setUntouched(marks);
      announce("Register saved.");
      // The register as it now stands: what was suggested is saved, and a changed mark says who changed it.
      const setAt = new Date();
      const mine = (userId: string, mark: RegisterMark): AttendanceMark => ({ practiceId: practice.id, userId, mark, setBy: data.viewerId, setAt });
      setData({
        ...data,
        marks: Object.entries(marks).map(([userId, mark]) => (userId in changes ? mine(userId, mark) : data.marks.find((m) => m.userId === userId) ?? mine(userId, mark))),
        log: [...data.log, ...Object.entries(changes).flatMap(([userId, mark]) => (mark ? [mine(userId, mark)] : []))],
      });
      setJustSaved(true);
      onSaved?.();
    } catch (e) {
      setError(`Couldn’t save the register. ${message(e)}`.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="reg-page">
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
                  onMark={(m) => {
                    setJustSaved(false);
                    setMarkState((prev) => ({ ...prev, [row.member.id]: m }));
                  }} />
              ))}
            </ul>
          )}
          <div className="reg-savebar">
            {justSaved && !dirty && <span className="reg-saved">Register saved ✓</span>}
            <button type="button" className="reg-save" disabled={saving || register.rows.length === 0} onClick={save}>
              {saving ? "Saving…" : "Save register"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
