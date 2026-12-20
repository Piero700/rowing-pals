// Port of DesignSystem/BoatTile.swift: one boat as the Boats page and a water session show it: its name and type, its
// rigging ("Sculls" for a sculling boat), whether it is published or how often a saved crew has been used, and the boat on its
// side with first names under the seats, scrolling when longer than the card (decision 88), in the coach's colour for it.
// The tile opens the boat; its red Delete button (the app's swipe) sits beside it and asks first.
import { Link } from "react-router-dom";
import { boatTitle, firstName, riggingLine } from "../rules/boatRules";
import { label } from "../rules/boatType";
import type { BoatSeat, BoatSetup } from "../rules/boatType";
import { RaceBoat } from "./drawing/RaceBoat";
import { SidewaysBoatStrip } from "./drawing/SidewaysBoatStrip";
import { PUBLISH_LABELS } from "./waterSessionModel";
import type { PublishState } from "./waterSessionModel";
import "../fleet/fleet.css";

export type TileFooter = { kind: "sent"; state: PublishState } | { kind: "uses"; count: number };

export interface BoatTileProps {
  name: string;
  setup: BoatSetup;
  seats: readonly BoatSeat[];
  /** Names by user id. */
  names: ReadonlyMap<string, string>;
  footer: TileFooter;
  colour: string | null;
  /** Where the tile leads (crewing the boat). */
  to: string;
  /** The wide layout's open boat: a brand edge. */
  selected?: boolean;
  onDelete?: () => void;
  disabled?: boolean;
  /** "Chet is out of action": the crew's boat can't be used (decision 137). */
  flag?: string | null;
}

export function usesText(count: number): string {
  return count === 1 ? "Used once" : `Used ${count} times`;
}

export function BoatTile({ name: given, setup, seats, names, footer, colour, to, selected = false, onDelete, disabled = false, flag = null }: BoatTileProps) {
  const name = boatTitle(given, setup.type);
  const bySeat = new Map(seats.map((s) => [s.seat, firstName(names.get(s.userId))]));
  return (
    <div className={`bt-tile${selected ? " bt-tile-selected" : ""}`}>
      <Link className="bt-link" to={to} aria-label={`${name}, ${label(setup.type)}${flag ? `. ${flag}` : ""}`}>
        <span className="bt-head">
          <span className="bt-name">{name}</span>
          <span className="bt-type num">{label(setup.type)}</span>
          <span className="bt-spacer" />
          {flag && <span className="fl-flag">{flag}</span>}
          {footer.kind === "sent" ? (
            <span className={`bt-sent${footer.state === "published" ? " bt-sent-yes" : footer.state === "changed" ? " bt-sent-changed" : ""}`}>{PUBLISH_LABELS[footer.state]}</span>
          ) : (
            <span className="bt-uses num">{usesText(footer.count)}</span>
          )}
        </span>
        <span className="bt-rigging">{riggingLine(setup)}</span>
      </Link>
      <SidewaysBoatStrip>
        {(width) => <RaceBoat boat={{ setup, names: bySeat, colour }} minWidth={width} />}
      </SidewaysBoatStrip>
      {onDelete && (
        <button type="button" className="bt-delete" aria-label={`Delete ${name}`} disabled={disabled} onClick={onDelete}>Delete</button>
      )}
    </div>
  );
}
