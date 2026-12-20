import { useId, useRef, useState } from "react";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { useDialog } from "../shared/useDialog";
import { byName, vehicleKindName, type FleetItem, type Person, type RaceBoat, type Vehicle, type VehicleKind } from "./raceModel";
import type { VehicleDraft } from "./raceService";

const KINDS: VehicleKind[] = ["trailer", "minibus", "car"];
const message = (e: unknown) => (e instanceof Error ? e.message : "");
const pad = (n: number) => String(n).padStart(2, "0");
/** A local instant as a datetime-local box holds it, "2027-01-22T17:00". */
const localText = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** What a new vehicle starts as: a car with the driver who offered and their seats, or an empty trailer or minibus. */
export function newVehicleDraft(kind: VehicleKind, driver: { id: string; seats: number | null } | null = null): VehicleDraft {
  return {
    kind, label: "", driverId: driver?.id ?? null, seats: kind === "trailer" ? 0 : driver?.seats ?? (kind === "minibus" ? 15 : 4),
    leavesAt: "", leavesFrom: "", loadAt: null, note: "", boatIds: [], itemIds: [],
  };
}

export const draftOf = (v: Vehicle): VehicleDraft => ({
  kind: v.kind, label: v.label ?? "", driverId: v.driverId, seats: v.seats, leavesAt: v.leavesAt ?? "", leavesFrom: v.leavesFrom ?? "",
  loadAt: v.loadAt, note: v.note ?? "", boatIds: [...v.boatIds], itemIds: [...v.itemIds],
});

/** Add or edit a trailer, minibus or car: for a trailer its tow driver, loading time, the crews' boats and the oars it
 * carries; for a minibus or car its driver, seats (counting the driver), and when and where it leaves. */
export function VehicleDialog({ start, isNew, people, canDriveIds, boats, fleet, onSave, onDelete, onClose }: {
  start: VehicleDraft;
  isNew: boolean;
  people: ReadonlyMap<string, Person>;
  /** Those who said they can drive: first in the driver list. */
  canDriveIds: ReadonlySet<string>;
  boats: readonly RaceBoat[];
  fleet: ReadonlyMap<string, FleetItem>;
  onSave: (d: VehicleDraft) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [d, setD] = useState<VehicleDraft>(start);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy, active: !asking });
  const change = (patch: Partial<VehicleDraft>) => setD({ ...d, ...patch });
  const trailer = d.kind === "trailer";
  const everyone = [...people.values()].sort(byName);
  const drivers = everyone.filter((p) => canDriveIds.has(p.id));
  const others = everyone.filter((p) => !canDriveIds.has(p.id));
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((x) => x !== id));
  // Out-of-action items stay listed only if already on the trailer.
  const items = [...fleet.values()].filter((f) => f.condition !== "out" || d.itemIds.includes(f.id))
    .sort((a, b) => (a.kind === b.kind ? byName(a, b) : a.kind === "oars" ? -1 : 1));

  async function run(what: string, act: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await act();
      onClose();
    } catch (e) {
      setError(`${what} ${message(e)}`.trim());
      setBusy(false);
    }
  }

  const title = isNew ? `Add ${vehicleKindName(d.kind).toLowerCase()}` : `Edit ${vehicleKindName(d.kind).toLowerCase()}`;
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>{title}</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy} onClick={() => void run("Couldn’t save it.", () => onSave(d))}>{busy ? "Saving…" : "Save"}</button>
        </div>
        <fieldset className="pe-fieldset rc-dialog-body" disabled={busy}>
          <div className="pe-segments" role="radiogroup" aria-label="Kind">
            {KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={d.kind === k} className="pe-segment"
                onClick={() => change({ kind: k, seats: k === "trailer" ? 0 : d.seats || (k === "minibus" ? 15 : 4) })}>{vehicleKindName(k)}</button>
            ))}
          </div>
          <div className="rc-card">
            <label className="rc-row">Name
              <span className="rc-value"><input aria-label="Name" maxLength={60} placeholder={d.kind === "car" ? "Ann’s car" : vehicleKindName(d.kind)} value={d.label} onChange={(e) => change({ label: e.target.value })} /></span>
            </label>
            <label className="rc-row">{trailer ? "Tow driver" : "Driver"}
              <span className="rc-value">
                <select aria-label={trailer ? "Tow driver" : "Driver"} value={d.driverId ?? ""} onChange={(e) => change({ driverId: e.target.value || null })}>
                  <option value="">No driver yet</option>
                  {drivers.length > 0 && <optgroup label="Can drive">{drivers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
                  <optgroup label="Everyone">{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
                </select>
              </span>
            </label>
            {!trailer && (
              <label className="rc-row">Seats, counting the driver
                <span className="rc-value"><input type="number" className="rc-pounds" aria-label="Seats" min={1} max={60} value={d.seats}
                  onChange={(e) => change({ seats: Math.max(0, Math.min(60, Math.round(Number(e.target.value) || 0))) })} /></span>
              </label>
            )}
            {trailer && (
              <label className="rc-row">Load
                <span className="rc-value"><input type="datetime-local" aria-label="Load" value={d.loadAt ? localText(d.loadAt) : ""}
                  onChange={(e) => change({ loadAt: e.target.value ? new Date(e.target.value) : null })} /></span>
              </label>
            )}
            <label className="rc-row">Leaves at
              <span className="rc-value"><input type="time" aria-label="Leaves at" value={d.leavesAt} onChange={(e) => change({ leavesAt: e.target.value })} /></span>
            </label>
            <label className="rc-row">Leaves from
              <span className="rc-value"><input aria-label="Leaves from" maxLength={80} placeholder="boathouse" value={d.leavesFrom} onChange={(e) => change({ leavesFrom: e.target.value })} /></span>
            </label>
          </div>
          {trailer && (
            <>
              <h3 className="pe-heading">Boats</h3>
              {boats.length === 0 ? <p className="rc-hint">No crews on the race yet.</p> : (
                <div className="rc-card rc-checks">
                  {boats.map((b) => {
                    const hull = b.fleetItemId ? fleet.get(b.fleetItemId)?.name : null;
                    return (
                      <label key={b.id} className="rc-check">
                        <input type="checkbox" checked={d.boatIds.includes(b.id)} onChange={(e) => change({ boatIds: toggle(d.boatIds, b.id, e.target.checked) })} />
                        {hull ? `${hull} (${b.boatType})` : `${b.name} (${b.boatType})`}{hull && <span className="rc-faint"> · {b.name}</span>}
                      </label>
                    );
                  })}
                </div>
              )}
              {items.length > 0 && (
                <>
                  <h3 className="pe-heading">Oars and other kit</h3>
                  <div className="rc-card rc-checks">
                    {items.map((f) => (
                      <label key={f.id} className="rc-check">
                        <input type="checkbox" checked={d.itemIds.includes(f.id)} onChange={(e) => change({ itemIds: toggle(d.itemIds, f.id, e.target.checked) })} />
                        {f.name}{f.boatType && <span className="rc-faint"> · {f.boatType}</span>}
                      </label>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          <textarea className="grouped-field ev-note" aria-label="Note" maxLength={400} placeholder="Note: park at the back of the boathouse." value={d.note} onChange={(e) => change({ note: e.target.value })} />
          {!isNew && (
            <div className="to">
              <button type="button" className="to-button" onClick={() => setAsking(true)}>Delete {vehicleKindName(d.kind).toLowerCase()}</button>
            </div>
          )}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </fieldset>
      </div>
      {asking && (
        <SeriesChoice title={`Delete this ${vehicleKindName(d.kind).toLowerCase()}?`} message="Everyone in it goes back to No seat yet."
          choices={[{ label: "Delete", destructive: true, onChoose: () => { setAsking(false); void run("Couldn’t delete it.", onDelete); } }]}
          dismissLabel="Keep it" onDismiss={() => setAsking(false)} />
      )}
    </div>
  );
}
