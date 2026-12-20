import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getSupabase } from "../lib/supabase";
import { saveErrorMessage } from "../week/saveErrorMessage";
import { type FleetChoice, loadFleet, reportDamage } from "./clubService";
import { prepareDamagePhoto } from "./damagePhoto";
import { GoCard } from "./GoCard";
import { GoLink } from "./GoLink";
import { loadMe } from "./goData";
import { LoadFailed, Loading } from "./PageStates";
import { Label, SubPage } from "./SubPage";
import { usePageLoad } from "./usePageLoad";

const choiceText = (f: FleetChoice) => [f.name, f.boatType, f.out ? "Out of action" : null].filter(Boolean).join(" · ");

/** Report damage: which boat or oars, what’s wrong, and a photo if they have one. Any member can; coaches see it on Boats. */
export function ReportDamagePage() {
  const [params] = useSearchParams();
  const { data, failed, reload } = usePageLoad(async (client) => {
    const me = await loadMe(client);
    return { me, fleet: me.clubId ? await loadFleet(client, me.clubId) : null };
  });
  const [itemId, setItemId] = useState(params.get("item") ?? "");
  const [what, setWhat] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const title = "Report damage";
  if (failed) return <SubPage title={title}><LoadFailed what="your club’s boats" onRetry={() => void reload()} /></SubPage>;
  if (!data) return <SubPage title={title}><Loading /></SubPage>;
  const fleet = data.fleet ?? [];
  if (fleet.length === 0) {
    return <SubPage title={title}><p className="form-notice">Your club hasn’t added its boats to Rowing Pals yet. Tell a coach what’s broken.</p></SubPage>;
  }
  if (sent) {
    return (
      <SubPage title={title}>
        <p className="form-notice" role="status">{`Reported: ${sent}. Your coaches can see it now.`}</p>
        <button className="form-link" type="button" onClick={() => {
          setSent(null);
          setItemId("");
          setWhat("");
          setPhoto(null);
        }}>Report something else</button>
        <GoLink className="form-link" to="/">Back to your week</GoLink>
      </SubPage>
    );
  }
  const chosen = fleet.find((f) => f.id === itemId) ?? null;
  const ready = chosen !== null && what.trim().length > 0;
  const send = async () => {
    if (!chosen) {
      setError("Choose the boat or oars.");
      return;
    }
    if (!what.trim()) {
      setError("Say what’s wrong.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const jpeg = photo ? await prepareDamagePhoto(photo) : null;
      await reportDamage(getSupabase(), data.me, { itemId: chosen.id, what, photo: jpeg });
      setSent(chosen.name);
    } catch (e) {
      const plain = e instanceof Error && !(e as { code?: unknown }).code ? e.message : null;
      setError(plain && !/fetch|network/i.test(plain) ? plain : saveErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const boats = fleet.filter((f) => f.kind === "boat");
  const oars = fleet.filter((f) => f.kind === "oars");
  return (
    <SubPage title={title}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void send();
      }}>
        <Label>What’s broken</Label>
        <GoCard>
          <div className="grouped-row">
            <label className="grouped-row-label go-field-label" htmlFor="damage-item">Boat or oars</label>
            <span className="grouped-row-value">
              <select id="damage-item" className="grouped-input" value={itemId} onChange={(e) => setItemId(e.target.value)}>
                <option value="">Choose</option>
                {boats.length > 0 && <optgroup label="Boats">{boats.map((f) => <option key={f.id} value={f.id}>{choiceText(f)}</option>)}</optgroup>}
                {oars.length > 0 && <optgroup label="Oars">{oars.map((f) => <option key={f.id} value={f.id}>{choiceText(f)}</option>)}</optgroup>}
              </select>
            </span>
          </div>
          <textarea className="go-textarea" aria-label="What’s wrong" placeholder="What’s wrong: bow rigger loose, crack by 3 seat…" value={what}
            maxLength={1000} rows={4} onChange={(e) => setWhat(e.target.value)} />
        </GoCard>

        <Label>Photo (optional)</Label>
        <GoCard>
          {photo ? (
            <div className="go-link-row">
              <span className="go-clip">{photo.name}</span>
              <button className="go-row-value go-row-button go-error" type="button" onClick={() => setPhoto(null)}>Remove</button>
            </div>
          ) : (
            <label className="go-link-row go-file">
              <span>Add a photo</span>
              <span className="go-row-value go-brand">Choose</span>
              <input className="go-visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
                setPhoto(e.target.files?.[0] ?? null);
                e.target.value = "";
              }} />
            </label>
          )}
        </GoCard>
        <p className="form-notice">Only you and your club’s coaches see the photo.</p>

        <div className="form-gap" />
        <button className="form-button" type="submit" disabled={busy || !ready}>{busy ? "Sending…" : "Report damage"}</button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </SubPage>
  );
}
