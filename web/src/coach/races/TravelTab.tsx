import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { getSupabase } from "../../lib/supabase";
import { announce } from "../shared/announce";
import { countText } from "../shared/display";
import {
  canDrive, coxIds, freeText, leavesText, loadText, travelPlan, vehicleKindName, vehicleTitle, type Person, type Vehicle, type VehicleKind,
} from "./raceModel";
import type { RaceDetail, VehicleDraft } from "./raceService";
import { deleteRaceVehicle, saveRaceVehicle, setRaceSeat } from "./raceService";
import { VehicleDialog, draftOf, newVehicleDraft } from "./VehicleDialog";

const message = (e: unknown) => (e instanceof Error ? e.message : "");
const DRAG_TYPE = "text/plain";

/** Move to…: the vehicles with a free seat, and No seat yet for someone who has one. */
function MoveMenu({ person, current, vehicles, free, titleOf, onMove }: {
  person: Person; current: string | null; vehicles: readonly Vehicle[]; free: ReadonlyMap<string, number>;
  titleOf: (v: Vehicle) => string; onMove: (vehicleId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (id: string | null) => {
    setOpen(false);
    onMove(id);
  };
  const targets = vehicles.filter((v) => v.id !== current && v.driverId !== person.id);
  return (
    <div className="rc-menu-wrap" ref={wrap}>
      <button ref={button} type="button" className="rc-button rc-plain" aria-haspopup="menu" aria-expanded={open} aria-label={`Move ${person.name} to…`}
        onClick={() => setOpen((o) => !o)}>Move to…</button>
      {open && (
        <div className="cf-menu" role="menu" aria-label={`Move ${person.name} to`}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              close();
            }
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const items = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];
            const at = items.indexOf(document.activeElement as HTMLElement);
            items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
          }}>
          {targets.map((v) => (
            <button key={v.id} type="button" role="menuitem" className="cf-menu-item num" tabIndex={-1} disabled={(free.get(v.id) ?? 0) === 0} onClick={() => pick(v.id)}>
              {titleOf(v)} · {freeText(free.get(v.id) ?? 0)}
            </button>
          ))}
          {targets.length === 0 && <span className="cf-menu-item rc-faint">Add a car or minibus first</span>}
          {current !== null && <button type="button" role="menuitem" className="cf-menu-item" tabIndex={-1} onClick={() => pick(null)}>No seat yet</button>}
        </div>
      )}
    </div>
  );
}

/** A race's Travel tab (decision 137): the trailer with its tow driver, boats and loading time; the minibus and cars with
 * their driver, seats and when and where they leave; beside them everyone in a crew with No seat yet (Move to…, or drag a
 * name onto a car) and who said they can drive. Publish travel is in the page's header. */
export function TravelTab({ detail, client, onChanged }: { detail: RaceDetail; client?: SupabaseClient; onChanged: () => void }) {
  const db = () => client ?? getSupabase();
  const { race, people } = detail;
  const plan = travelPlan(detail.vehicles, detail.seats, detail.boats, people);
  const coxes = coxIds(detail.boats);
  const drivers = canDrive(detail.drivers, detail.vehicles, people);
  const [editing, setEditing] = useState<{ id: string | null; draft: VehicleDraft } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const titleOf = (v: Vehicle) => vehicleTitle(v, people);
  const nameOf = (id: string) => people.get(id)?.name ?? "Someone";
  const seatOf = new Map(detail.seats.map((s) => [s.userId, s.vehicleId]));

  async function move(userId: string, vehicleId: string | null) {
    if ((seatOf.get(userId) ?? null) === vehicleId) return;
    setBusy(true);
    setError(null);
    try {
      await setRaceSeat(db(), race.id, userId, vehicleId);
      const to = vehicleId ? detail.vehicles.find((v) => v.id === vehicleId) : null;
      announce(`${nameOf(userId)} ${to ? `moved to ${titleOf(to)}` : "has no seat yet"}.`);
      onChanged();
    } catch (e) {
      setError(`Couldn’t move ${nameOf(userId)}. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  const dragStart = (userId: string) => (e: DragEvent) => {
    e.dataTransfer.setData(DRAG_TYPE, userId);
    e.dataTransfer.effectAllowed = "move";
  };
  const dropOn = (target: string | null, room: boolean) => ({
    onDragOver: (e: DragEvent) => {
      if (!room) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setOver(target ?? "none");
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const id = e.dataTransfer.getData(DRAG_TYPE);
      if (id) void move(id, target);
    },
  });

  const add = (kind: VehicleKind, driver: { id: string; seats: number | null } | null = null) => setEditing({ id: null, draft: newVehicleDraft(kind, driver) });

  return (
    <div className="rc-cols">
      <div className="rc-grow">
        <div className="cf-bar">
          <button type="button" className="rc-button" onClick={() => add("trailer")}>Add trailer</button>
          <button type="button" className="rc-button" onClick={() => add("minibus")}>Add minibus</button>
          <button type="button" className="rc-button" onClick={() => add("car")}>Add car</button>
        </div>
        {detail.vehicles.length === 0 && <p className="form-notice">No trailer, minibus or cars yet. Add them, then give everyone in a crew a seat.</p>}
        <div className="rc-vehicles">
          {detail.vehicles.map((v) => {
            const passengers = plan.passengers.get(v.id) ?? [];
            const free = plan.free.get(v.id) ?? 0;
            const driver = v.driverId ? nameOf(v.driverId) : null;
            const side = v.kind === "trailer" ? (driver ? `Tow: ${driver}` : "No tow driver yet")
              : v.kind === "minibus" ? `${driver ?? "No driver yet"} · ${v.seats} seats` : `${driver && !v.label ? "" : `${driver ?? "No driver yet"} · `}${v.seats} seats`;
            const leaves = leavesText(v);
            return (
              <section key={v.id} className={`rc-card${over === v.id ? " rc-drop" : ""}`} aria-label={titleOf(v)} {...dropOn(v.id, free > 0)}>
                <div className="rc-row rc-row-head">{titleOf(v)}<span className="rc-value rc-hint num">{side}</span>
                  <button type="button" className="rc-button rc-plain" aria-label={`Edit ${titleOf(v)}`} onClick={() => setEditing({ id: v.id, draft: draftOf(v) })}>Edit</button>
                </div>
                {v.kind === "trailer" && v.loadAt && <div className="rc-row rc-sec num">Load {loadText(v.loadAt)}</div>}
                {leaves && <div className="rc-row rc-sec num">{leaves}</div>}
                {v.kind === "trailer" && v.boatIds.map((id) => {
                  const b = detail.boats.find((x) => x.id === id);
                  if (!b) return null;
                  const hull = b.fleetItemId ? detail.fleet.get(b.fleetItemId)?.name : null;
                  return <div key={id} className="rc-row">{hull ?? b.name} ({b.boatType})</div>;
                })}
                {v.kind === "trailer" && v.itemIds.map((id) => {
                  const f = detail.fleet.get(id);
                  return f ? <div key={id} className="rc-row rc-faint">{f.name}{f.boatType ? `: ${f.boatType}` : ""}</div> : null;
                })}
                {passengers.map((id) => {
                  const p = people.get(id) ?? { id, name: "Someone", category: null };
                  return (
                    <div key={id} className="rc-row rc-person" draggable onDragStart={dragStart(id)}>
                      {p.name}{coxes.has(id) && <span className="rc-tag">Cox</span>}
                      <span className="rc-value"><MoveMenu person={p} current={v.id} vehicles={detail.vehicles} free={plan.free} titleOf={titleOf} onMove={(to) => void move(id, to)} /></span>
                    </div>
                  );
                })}
                {v.note && <div className="rc-row rc-sec">{v.note}</div>}
                {(v.kind !== "trailer" || v.seats > 0) && <div className="rc-row rc-faint num">{freeText(free)}</div>}
              </section>
            );
          })}
        </div>
        {error && <p className="cal-error" role="alert">{error}</p>}
      </div>
      <aside className="rc-panel" aria-label="No seat yet">
        <h2 className="num">No seat yet <span className="rc-faint">{plan.noSeat.length}</span></h2>
        <div className={`rc-card${over === "none" ? " rc-drop" : ""}`} {...dropOn(null, true)}>
          {plan.noSeat.length === 0 && <div className="rc-row rc-faint">{detail.boats.some((b) => b.seats.length > 0) ? "Everyone in a crew has a seat." : "Nobody is crewed yet."}</div>}
          {plan.noSeat.map((p) => (
            <div key={p.id} className="rc-row rc-person" draggable={!busy} onDragStart={dragStart(p.id)}>
              {p.name}{coxes.has(p.id) && <span className="rc-tag">Cox</span>}
              <span className="rc-value"><MoveMenu person={p} current={null} vehicles={detail.vehicles} free={plan.free} titleOf={titleOf} onMove={(to) => void move(p.id, to)} /></span>
            </div>
          ))}
        </div>
        <p className="rc-hint num">{countText(plan.totalFree, "free seat")}. Drag a name onto a car, or use Move to…</p>
        <p className="rc-label">Can drive</p>
        <div className="rc-card">
          {drivers.length === 0 && <div className="rc-row rc-faint">Nobody has said yet. Rowers say on their phone if they can drive, with how many seats.</div>}
          {drivers.map((d) => (
            <div key={d.person.id} className="rc-row">{d.person.name}
              <span className="rc-value num">{d.text}
                {!d.driving && <button type="button" className="rc-button rc-plain" aria-label={`Add ${d.person.name}’s car`} onClick={() => add("car", { id: d.person.id, seats: d.seats })}>Add car</button>}
              </span>
            </div>
          ))}
        </div>
      </aside>
      {editing && (
        <VehicleDialog start={editing.draft} isNew={editing.id === null} people={people} boats={detail.boats.filter((b) => b.seats.length > 0)} fleet={detail.fleet}
          canDriveIds={new Set(detail.drivers.filter((d) => d.drives === "car").map((d) => d.userId))}
          onClose={() => setEditing(null)}
          onSave={async (d) => {
            await saveRaceVehicle(db(), editing.id, race.id, d);
            announce(`${vehicleKindName(d.kind)} saved.`);
            onChanged();
          }}
          onDelete={async () => {
            if (!editing.id) return;
            await deleteRaceVehicle(db(), editing.id);
            announce(`${vehicleKindName(editing.draft.kind)} deleted.`);
            onChanged();
          }} />
      )}
    </div>
  );
}
