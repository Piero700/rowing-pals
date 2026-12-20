// Boats › Fleet (decision 137, draft I): the club's boats and oars in a table (Boat, Type, Make, Crew weight, Condition,
// Next used) with Type and Needs attention filters, and beside it the open one: its damage report with Out of action
// and Fixed, or what it is. The address holds the open one (/boats/fleet/:itemId); Add boat or oars and Edit open a dialog.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { FilterChip } from "../shared/CoachFilterBar";
import { SplitView } from "../shell/SplitView";
import { useWide } from "../shell/useWide";
import { FleetItemDialog } from "./FleetItemDialog";
import { FleetPanel } from "./FleetPanel";
import { conditionText, fleetLink, matchesType, needsAttention, nextUsedText, ordered, typeOptions, usesByItem } from "./fleetRules";
import type { FleetData, FleetItem } from "./fleetService";
import "./fleet.css";

export type FleetEditing = FleetItem | "new" | null;

export function FleetView({ fleet, selectedId, client, toolbarStart, editing, onEdit, onChanged }: {
  fleet: FleetData;
  /** The one open in the panel, from the address. */
  selectedId: string | null;
  client?: SupabaseClient;
  /** The Crewing · Fleet switch, at the start of the toolbar. */
  toolbarStart?: ReactNode;
  /** The dialog open: a boat or oars, "new" for Add boat or oars, or null. The page's header button opens "new". */
  editing: FleetEditing;
  onEdit: (editing: FleetEditing) => void;
  /** Something changed: the fleet reads again. */
  onChanged: () => void;
}) {
  const navigate = useNavigate();
  const wide = useWide();
  const [type, setType] = useState("all");
  const [attentionOnly, setAttentionOnly] = useState(false);

  const all = useMemo(() => ordered(fleet.items), [fleet.items]);
  const uses = useMemo(() => usesByItem(fleet.uses), [fleet.uses]);
  const attention = all.filter(needsAttention).length;
  const shown = all.filter((i) => matchesType(i, type) && (!attentionOnly || needsAttention(i)));
  const open = (id: string) => navigate(fleetLink(id));

  // Wide, with none open: the first boat with damage reported, so the boatman sees it straight away.
  const reported = new Set(fleet.openReports.map((r) => r.itemId));
  const fallback = wide && selectedId === null ? all.find((i) => reported.has(i.id)) ?? null : null;
  const selected = all.find((i) => i.id === selectedId) ?? fallback;

  const table = all.length === 0 ? (
    <p className="fl-empty">No boats or oars yet. Press Add boat or oars to list the club’s, so crews can be put in them and damage can be reported.</p>
  ) : shown.length === 0 ? (
    <p className="fl-empty">Nothing matches these filters.</p>
  ) : (
    <div className="fl-table-card">
      <table className="fl-table">
        <thead>
          <tr><th scope="col">Boat</th><th scope="col">Type</th><th scope="col">Make</th><th scope="col">Crew weight</th><th scope="col">Condition</th><th scope="col">Next used</th></tr>
        </thead>
        <tbody>
          {shown.map((item) => {
            const condition = conditionText(item);
            const next = nextUsedText(item, uses);
            const isSelected = selected?.id === item.id;
            return (
              <tr key={item.id} className={isSelected ? "fl-row-selected" : undefined} aria-current={isSelected ? "true" : undefined}>
                <th scope="row">
                  <button type="button" className={`fl-name-button${item.kind === "boat" ? " fl-boat" : ""}`} onClick={() => open(item.id)}>{item.name}</button>
                </th>
                <td className="num">{item.boatType ?? ""}</td>
                <td>{item.make ?? ""}</td>
                <td className="num">{item.crewWeight ?? ""}</td>
                <td className={`fl-tone-${condition.tone}`}>{condition.text}</td>
                <td className={next === "–" ? "fl-faint num" : "num"}>{next}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const detail = selected ? (
    <FleetPanel key={selected.id} item={selected} fleet={fleet} client={client} onEdit={() => onEdit(selected)} onChanged={onChanged} />
  ) : null;

  return (
    <>
      <div className="bt-toolbar">
        {toolbarStart}
        {(wide || selectedId === null) && all.length > 0 && (
          <>
            <FilterChip label="Type" value={type} options={typeOptions(all)} onPick={setType} />
            <div className={attentionOnly ? "cf-chip cf-chip-set" : "cf-chip"}>
              <button type="button" className="cf-chip-button" aria-pressed={attentionOnly} onClick={() => setAttentionOnly((on) => !on)}>
                <span className="cf-chip-text">Needs attention<span className="fl-count">{attention}</span></span>
              </button>
            </div>
          </>
        )}
      </div>
      <SplitView list={table} detail={detail} onBack={() => navigate(fleetLink())} />
      {editing !== null && (
        <FleetItemDialog
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? null : editing}
          client={client}
          onClose={() => onEdit(null)}
          onSaved={(id) => {
            onEdit(null);
            onChanged();
            if (editing === "new") open(id);
          }}
          onDeleted={() => {
            onEdit(null);
            onChanged();
            navigate(fleetLink(), { replace: true });
          }}
        />
      )}
    </>
  );
}
