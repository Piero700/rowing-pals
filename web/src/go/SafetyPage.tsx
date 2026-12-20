import { useEffect, useState } from "react";
import { getSupabase } from "../lib/supabase";
import { saveErrorMessage } from "../week/saveErrorMessage";
import { dayLabel } from "../coach/rules/calendarRules";
import { GoCard } from "./GoCard";
import { dayName, loadMe } from "./goData";
import { LoadFailed, Loading } from "./PageStates";
import { changedDetails, loadMySafety, type MySafety, type SafetyDraft, saveMySafety } from "./safetyService";
import { Label, SubPage } from "./SubPage";
import { usePageLoad } from "./usePageLoad";

const draftOf = (s: MySafety): SafetyDraft => ({
  emergencyName: s.emergencyName,
  emergencyPhone: s.emergencyPhone,
  emergencyRelation: s.emergencyRelation,
  medicalNotes: s.medicalNotes,
  brNumber: s.brNumber,
  carDriver: s.carDriver,
});

function Field({ id, label, value, onChange, type = "text", max, auto, upper = false }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  max: number;
  auto?: string;
  upper?: boolean;
}) {
  return (
    <div className="grouped-row">
      <label className="grouped-row-label go-field-label" htmlFor={id}>{label}</label>
      <span className="grouped-row-value">
        <input id={id} className="grouped-input" type={type} value={value} maxLength={max} autoComplete={auto} placeholder="Add"
          autoCapitalize={upper ? "characters" : undefined} onChange={(e) => onChange(upper ? e.target.value.toUpperCase() : e.target.value)} />
      </span>
    </div>
  );
}

/** The rower’s safety details: emergency contact, medical notes (and who can see them), British Rowing no., and whether
 * they can drive. Swim test and capsize drill are recorded by the club and shown here. */
export function SafetyPage() {
  const { data, failed, reload } = usePageLoad(async (client) => {
    const me = await loadMe(client);
    return { safety: await loadMySafety(client, me) };
  });
  const safety = data?.safety ?? null;
  const [draft, setDraft] = useState<SafetyDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (safety) setDraft(draftOf(safety));
  }, [safety]);

  const title = "My safety details";
  if (failed) return <SubPage title={title}><LoadFailed what="your safety details" onRetry={() => void reload()} /></SubPage>;
  if (!data) return <SubPage title={title}><Loading /></SubPage>;
  if (!safety) return <SubPage title={title}><p className="form-notice">Safety details aren’t on Rowing Pals for your club yet.</p></SubPage>;
  if (!draft) return <SubPage title={title}><Loading /></SubPage>;

  const changes = changedDetails(draftOf(safety), draft);
  const dirty = Object.keys(changes).length > 0;
  const set = (change: Partial<SafetyDraft>) => {
    setSaved(false);
    setDraft({ ...draft, ...change });
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await saveMySafety(getSupabase(), changes);
      setSaved(true);
      await reload();
    } catch (e) {
      setError(saveErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage title={title}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (dirty && !busy) void save();
      }}>
        <Label>Emergency contact</Label>
        <GoCard>
          <Field id="safety-name" label="Name" value={draft.emergencyName} max={80} auto="off" onChange={(v) => set({ emergencyName: v })} />
          <Field id="safety-phone" label="Phone" type="tel" value={draft.emergencyPhone} max={40} auto="off" onChange={(v) => set({ emergencyPhone: v })} />
          <Field id="safety-relation" label="Who they are to you" value={draft.emergencyRelation} max={40} auto="off" onChange={(v) => set({ emergencyRelation: v })} />
        </GoCard>
        <p className="form-notice">Who your club rings if something happens to you on the water.</p>

        <Label>Medical notes</Label>
        <GoCard>
          <textarea id="safety-medical" className="go-textarea" aria-label="Medical notes" value={draft.medicalNotes} maxLength={1000} rows={4}
            placeholder="Asthma, allergies, anything your coaches should know" onChange={(e) => set({ medicalNotes: e.target.value })} />
        </GoCard>
        <p className="form-notice">
          Only your coaches and your club’s safety officer can read these: never other rowers, never in a list or a download. Only you can
          write them. Empty the box and save to delete them.
          {safety.medicalUpdatedAt && safety.medicalNotes ? ` Last changed ${dayLabel(safety.medicalUpdatedAt)}.` : ""}
        </p>

        <Label>Racing and driving</Label>
        <GoCard>
          <Field id="safety-br" label="British Rowing no." value={draft.brNumber} max={20} auto="off" upper onChange={(v) => set({ brNumber: v })} />
          <div className="grouped-row">
            <label className="grouped-row-label go-field-label" htmlFor="safety-car">I can drive a car to races</label>
            <span className="grouped-row-value">
              <input id="safety-car" className="go-check" type="checkbox" checked={draft.carDriver} onChange={(e) => set({ carDriver: e.target.checked })} />
            </span>
          </div>
        </GoCard>

        <Label>Recorded by your club</Label>
        <GoCard>
          <div className="go-link-row">
            <span>Swim test</span>
            <span className={`go-row-value num ${safety.swimTestOn ? "go-sec" : "go-faint"}`}>{safety.swimTestOn ? dayName(safety.swimTestOn) : "Not done"}</span>
          </div>
          <div className="go-link-row">
            <span>Capsize drill</span>
            <span className={`go-row-value num ${safety.capsizeDrillOn ? "go-sec" : "go-faint"}`}>{safety.capsizeDrillOn ? dayName(safety.capsizeDrillOn) : "Not done"}</span>
          </div>
        </GoCard>

        <div className="form-gap" />
        <button className="form-button" type="submit" disabled={!dirty || busy}>{busy ? "Saving…" : "Save"}</button>
        {error && <p className="form-error" role="alert">{error}</p>}
        {saved && !dirty && <p className="form-notice" role="status">Saved.</p>}
      </form>
    </SubPage>
  );
}
