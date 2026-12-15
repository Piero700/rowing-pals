// Port of DesignSystem/RaceBoatDrawing.swift (decision 113, canvas board "Boats like the World Rowing race graphics ·
// option A to scale"): a boat drawn top down on open water between buoy lines, the stern on the left trailing its
// wake and the bow ball on the right, every boat to scale with the single's slender hull, the crew at the catch with
// their oars, blades and kit in the coach's colour for the boat (decision 87), and an athlete tag under each rower:
// the seat's mark (C for the cox) and their name, in up to three rows so they never touch. Your rower is in brand
// blue with a ring, and your tag is blue. A single with you in it has no tag. At least `minWidth` wide, the boat in
// the middle; `SidewaysBoatStrip` scrolls it.
//
// Crewing (decisions 114, 130): drawn larger (34 pt per metre, or `pointsPerMetre` to fill the pane); a white ring round
// the seat being chosen for and a dashed one on each empty seat; each seat a button on the hull, at least 44 px, named
// for its seat; larger tags with each rower's 2k; and ? on a rower who hasn't said they can come.

import type { HTMLAttributes, ReactElement, ReactNode } from "react";
import { BOAT, RACE } from "../../tokens";
import { seatMark, seatName, seatPhrase, seatTitle, side } from "../../rules/boatRules";
import { ROWING_SIDE_LABELS } from "../../rules/calendarTypes";
import type { BoatSetup } from "../../rules/boatType";
import { isSculling, rowers } from "../../rules/boatType";
import { boatColourName, normalisedColour } from "./boatPalette";
import type { RaceBoatLayout } from "./raceBoatLayout";
import { raceBoatLayout } from "./raceBoatLayout";
import type { Point } from "./raceBoatParts";
import { Ring, SeatMarkBadge, Tag, Water, Wake, cox as drawCox, hullPath, oar, rower as drawRower } from "./raceBoatParts";

export interface RaceBoatData {
  setup: BoatSetup;
  /** First names by seat (0 is the cox); an empty seat has none. */
  names: ReadonlyMap<number, string>;
  /** "#RRGGBB" for the hull, blades and kit; anything else is the plain boat. */
  colour?: string | null;
  /** Crewing: each seated rower's predicted 2k ("7:01") by seat, shown on their tag. */
  times?: ReadonlyMap<number, string>;
}

/** A rower who hasn't said they can come, or says they can't. */
export type SeatMark = "none" | "cant";
const SEAT_MARKS: Record<SeatMark, { symbol: string; words: string }> = {
  none: { symbol: "?", words: "hasn’t answered" }, cant: { symbol: "✕", words: "can’t make it" },
};

/** Extra attributes for a seat's named button (the crewing screen's drag handlers and data attributes). */
export type SeatButtonProps = HTMLAttributes<HTMLButtonElement> & { [key: `data-${string}`]: string | undefined };

export interface RaceBoatProps {
  boat: RaceBoatData;
  /** Overrides the scale (the crewing screen's, fitted to the wide pane). */
  pointsPerMetre?: number;
  /** The viewer's seat: brand blue with a ring. */
  highlightSeat?: number | null;
  /** Crewing: the seat being chosen for. */
  selectedSeat?: number | null;
  /** Crewing: a seat was pressed, on the hull or on its tag. Giving this turns crewing on, with its buttons. */
  onSeatTap?: (seat: number) => void;
  /**
   * The crewing look: larger, rings on the seats. Defaults to `onSeatTap` being given. `true` without
   * `onSeatTap` draws it without buttons; `false` with `onSeatTap` draws the ordinary boat, with tags and no buttons.
   */
  crewing?: boolean;
  /** Crewing: extra props for a seat's named button, such as the screen's drag handlers. */
  seatProps?: (seat: number) => SeatButtonProps;
  /** The water is at least this wide, the boat in the middle (the strip's width). */
  minWidth?: number;
  /** Crewing: a note for a seat's button ("Usually stroke side"). */
  notes?: ReadonlyMap<number, string>;
  /** Crewing: the seats whose rower hasn't answered, or can't come. */
  marks?: ReadonlyMap<number, SeatMark>;
  /** Drawn over the boat, in the drawing's own coordinates (the crewing screen's flip buttons). */
  overlay?: (layout: RaceBoatLayout) => ReactNode;
}

/** "Stern to bow: cox Kate, stroke Piero, seat 7 Tom, … bow Ben. You’re at 3 in this boat." */
export function raceBoatDescription(boat: RaceBoatData, layout: RaceBoatLayout, highlightSeat: number | null | undefined): string {
  const { type } = boat.setup;
  const crew = layout.seatsSternToBow.map((seat) => {
    const time = boat.times?.get(seat);
    return `${seatName(seat, type).toLowerCase()} ${boat.names.get(seat) ?? "empty"}${time ? `, 2k ${time}` : ""}`;
  });
  const painted = boatColourName(boat.colour);
  const prefix = painted ? `${painted} ${type} boat. ` : "";
  const mine = highlightSeat !== null && highlightSeat !== undefined ? ` ${seatPhrase(highlightSeat, type)} this boat.` : "";
  return `${prefix}Stern to bow: ${crew.join(", ")}.${mine}`;
}

export function RaceBoat(props: RaceBoatProps): ReactElement {
  const { boat, pointsPerMetre, highlightSeat = null, selectedSeat = null, onSeatTap, minWidth, notes, marks, overlay, seatProps } = props;
  const crewing = props.crewing ?? onSeatTap !== undefined;
  const { type } = boat.setup;
  const layout = raceBoatLayout({ type, pointsPerMetre, crewing, highlightSeat, minWidth });
  return (
    <div className="rb" style={{ width: layout.width, height: layout.height }}>
      <svg
        className="rb-svg" width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="img" aria-label={raceBoatDescription(boat, layout, highlightSeat)}
      >
        <BoatDrawing boat={boat} layout={layout} highlightSeat={highlightSeat} selectedSeat={selectedSeat} marks={marks}
          onSeatTap={crewing ? onSeatTap : undefined} />
      </svg>
      {crewing && onSeatTap ? (
        <SeatButtons boat={boat} layout={layout} selectedSeat={selectedSeat} onSeatTap={onSeatTap} notes={notes} marks={marks} seatProps={seatProps} />
      ) : null}
      {overlay ? overlay(layout) : null}
    </div>
  );
}

function BoatDrawing(
  { boat, layout, highlightSeat, selectedSeat, marks, onSeatTap }:
  {
    boat: RaceBoatData; layout: RaceBoatLayout; highlightSeat: number | null; selectedSeat: number | null;
    marks?: ReadonlyMap<number, SeatMark>; onSeatTap?: (seat: number) => void;
  },
): ReactElement {
  const g = layout.geometry;
  const { type } = boat.setup;
  const y = g.centreY;
  const k = g.scale;
  const left = layout.stern;
  const right = left + g.length;
  const colour = normalisedColour(boat.colour);
  const sculls = isSculling(type);

  // Oars first, so the hull sits over their looms.
  const oars: ReactElement[] = [];
  const handles = new Map<number, Point[]>();
  for (let seat = 1; seat <= rowers(type); seat += 1) {
    const pin = g.seats.get(seat);
    if (pin === undefined) continue;
    const sides = sculls ? [true, false] : [side(seat, boat.setup) === "stroke"];
    for (const up of sides) {
      const drawn = oar(left + pin, y, up, g, colour, `oar${seat}${up ? "u" : "d"}`);
      oars.push(drawn.node);
      handles.set(seat, [...(handles.get(seat) ?? []), drawn.handle]);
    }
  }

  const { low, high } = g.cockpit;
  const seams =
    `M ${left + 6} ${y} L ${left + low} ${y} M ${left + g.breakwaterTip} ${y} L ${right - 6} ${y}`;
  const hull = hullPath(left, right, y, g.halfBeam);
  const sheen = hullPath(left + g.length * 0.08, right - g.length * 0.08, y - g.halfBeam * 0.42, g.halfBeam * 0.3);
  const well = { x: left + low, y: y - g.halfBeam * 0.62, w: high - low, h: g.halfBeam * 1.24 };
  const coxSeat = g.seats.get(0);
  const ball = RACE.bowBall * k;

  // The crew: an empty seat has nobody in it.
  const centres = new Map<number, number>();
  const crew: ReactElement[] = [];
  for (const [seat, pin] of g.seats) {
    if (!boat.names.has(seat)) continue;
    const isMine = seat === highlightSeat;
    if (seat === 0) {
      crew.push(drawCox(left + pin, y, colour, isMine, k, `cox`));
      centres.set(seat, left + pin);
    } else {
      const drawn = drawRower(handles.get(seat) ?? [], y, sculls, colour, isMine, k, `rower${seat}`);
      crew.push(drawn.node);
      centres.set(seat, drawn.centre);
    }
  }

  const rings: ReactElement[] = [];
  if (layout.crewing) {
    for (const [seat, pin] of g.seats) {
      const isEmpty = !boat.names.has(seat);
      if (!isEmpty && seat !== selectedSeat) continue;
      const x = centres.get(seat) ?? layout.centreOfSeat(seat) ?? left + pin;
      rings.push(
        <Ring
          key={`ring${seat}`} cx={x} cy={y} scale={k} variant="seat"
          lineWidth={seat === selectedSeat ? BOAT.selectedLineWidth : RACE.ringLine}
          dash={isEmpty && seat !== selectedSeat ? BOAT.dash : undefined}
        />,
      );
    }
  }

  const tags: ReactElement[] = [];
  if (layout.showsTags) {
    layout.seatsSternToBow.forEach((seat, index) => {
      const x = centres.get(seat) ?? layout.centreOfSeat(seat) ?? left;
      const top = g.tagTop + (index % layout.tagRows) * layout.tagSize.step;
      tags.push(
        // The seat's button on the hull is the named one; its tag is a second way to press it, or to drop a rower on it.
        <g key={`tag${seat}`} className={onSeatTap ? "rb-tag-press" : undefined} data-seat={onSeatTap ? seat : undefined} onClick={onSeatTap && (() => onSeatTap(seat))}>
          <line className="rb-leader" x1={x} y1={y + g.halfBeam + 3} x2={x} y2={top} strokeWidth={RACE.leaderLine} />
          <Tag
            x={x} top={top} mark={seatMark(seat, type)} name={boat.names.get(seat) ?? "—"}
            time={layout.crewing ? boat.times?.get(seat) : undefined} size={layout.tagSize} widest={layout.crewing ? layout.tagWidthMax : undefined}
            isMine={seat === highlightSeat} bounds={layout.width}
          />
        </g>,
      );
    });
  }

  return (
    <g>
      <Water width={layout.width} height={layout.height} />
      <Wake stern={left} y={y} />
      {oars}
      <path
        className={colour === null ? "rb-shell rb-hull-edge" : "rb-hull-edge"} style={colour === null ? undefined : { fill: colour }}
        d={hull} strokeWidth={RACE.hullLine}
      />
      <path className="rb-sheen" d={sheen} />
      <path className="rb-hull-edge" d={seams} strokeWidth={RACE.seamLine} fill="none" />
      <rect className="rb-cockpit" x={well.x} y={well.y} width={well.w} height={well.h} rx={g.halfBeam * 0.62} />
      <path
        className="rb-hull-edge" fill="none" strokeWidth={RACE.breakwaterLine} strokeLinejoin="round"
        d={`M ${left + high + 2} ${y - g.halfBeam * 0.75} L ${left + g.breakwaterTip} ${y} L ${left + high + 2} ${y + g.halfBeam * 0.75}`}
      />
      {coxSeat === undefined ? null : (
        <rect
          className="rb-cockpit" x={left + coxSeat - 0.45 * g.ppm} y={y - g.halfBeam * 0.55} width={0.9 * g.ppm}
          height={g.halfBeam * 1.1} rx={g.halfBeam * 0.55}
        />
      )}
      <circle className="rb-rigger-fill" cx={right - 1.5} cy={y} r={ball} />
      {crew}
      {rings}
      {[...(marks ?? [])].map(([seat, mark]) => centres.has(seat)
        ? <SeatMarkBadge key={`mark${seat}`} cx={centres.get(seat)!} cy={y} scale={k} text={SEAT_MARKS[mark].symbol} /> : null)}
      {tags}
    </g>
  );
}

/** A button on each seat of the hull: the rower in it, or the dashed ring of an empty one, is drawn under it. */
function SeatButtons(
  { boat, layout, selectedSeat, onSeatTap, notes, marks, seatProps }:
  {
    boat: RaceBoatData; layout: RaceBoatLayout; selectedSeat: number | null; onSeatTap: (seat: number) => void;
    notes?: ReadonlyMap<number, string>; marks?: ReadonlyMap<number, SeatMark>; seatProps?: (seat: number) => SeatButtonProps;
  },
): ReactElement {
  const { type } = boat.setup;
  return (
    <>
      {layout.seatsSternToBow.map((seat) => {
        const x = layout.centreOfSeat(seat) ?? 0;
        const name = boat.names.get(seat);
        const time = boat.times?.get(seat);
        const seatSide = side(seat, boat.setup);
        const mark = marks?.get(seat);
        const about = name === undefined ? [] : [time && `2k ${time}`, mark && SEAT_MARKS[mark].words, notes?.get(seat)?.toLowerCase()].filter(Boolean);
        const label = `${seatTitle(seat, type)}${seatSide ? `, ${ROWING_SIDE_LABELS[seatSide].toLowerCase()}` : ""}: ${[name ?? "empty", ...about].join(", ")}`;
        return (
          <button
            key={seat} type="button"
            className={`rb-seat ${name === undefined ? "rb-seat-empty" : "rb-seat-filled"}${selectedSeat === seat ? " rb-seat-selected" : ""}`}
            style={{ left: x - BOAT.minTap / 2, top: layout.geometry.centreY - BOAT.minTap / 2, width: BOAT.minTap, height: BOAT.minTap }}
            aria-label={label} title={label} aria-pressed={selectedSeat === seat}
            {...seatProps?.(seat)}
            onClick={() => onSeatTap(seat)}
          />
        );
      })}
    </>
  );
}
