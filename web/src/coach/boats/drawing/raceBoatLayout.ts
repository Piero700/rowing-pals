// The sizes and positions of a whole drawing: the part of RaceBoatDrawing.swift that is arithmetic (its width and
// height, where a seat's person is across it, and the crewing screen's seat buttons under the water).

import { BOAT, RACE } from "../../tokens";
import type { BoatType } from "../../rules/boatType";
import { crewSize, rowers } from "../../rules/boatType";
import type { RaceBoatGeometry } from "./raceBoatGeometry";
import { raceBoatGeometry, raceBoatHeight, tagRowsFor } from "./raceBoatGeometry";

export interface RaceBoatLayoutInput {
  type: BoatType;
  /** Overrides the scale (the crewing screen's fitted one); otherwise crewing is 34, the rest 22. */
  pointsPerMetre?: number;
  crewing?: boolean;
  /** The viewer's seat: no tags for a single that is theirs. */
  highlightSeat?: number | null;
  /** Crewing: any seat shows a predicted 2k, so every button row is a line taller. */
  hasTimes?: boolean;
  /** The strip's width: the boat sits in the middle of at least this much water. */
  minWidth?: number;
}

export interface RaceBoatLayout {
  geometry: RaceBoatGeometry;
  crewing: boolean;
  /** Tags under the boat, except for a single that's yours and when crewing (the seat buttons are under it). */
  showsTags: boolean;
  width: number;
  height: number;
  /** Where the hull's stern is across the drawing. */
  stern: number;
  /** Where the seat's person is across the drawing, to open the strip on them; null for no such seat. */
  centreOfSeat(seat: number): number | null;
  crewButtonRows: number;
  /** One row of seat buttons, and the buttons' rows with the gap above them. */
  crewButtonRow: number;
  crewButtonsHeight: number;
  /** Seats from stern to bow, in the order their buttons alternate between the rows. */
  seatsSternToBow: number[];
  /** The top of a seat's button, measured from the top of the drawing. */
  crewButtonTop(seat: number): number;
  /** Every button's width: as wide as the closest two seats sharing a row allow. */
  crewButtonWidth: number;
  /** A seat's rigger pin, above the hull (`up`) or below it. */
  pin(seat: number, up: boolean): { x: number; y: number } | null;
}

export function raceBoatLayout(input: RaceBoatLayoutInput): RaceBoatLayout {
  const crewing = input.crewing ?? false;
  const geometry = raceBoatGeometry(input.type, input.pointsPerMetre ?? (crewing ? RACE.crewPointsPerMetre : RACE.pointsPerMetre));
  const g = geometry;
  const showsTags = !crewing && !(rowers(input.type) === 1 && input.highlightSeat === 1);
  const width = Math.max(g.boatWidth, input.minWidth ?? 0);
  const height = raceBoatHeight(g, showsTags ? tagRowsFor(input.type) : 0);
  const stern = (width - g.length) / 2;

  /** From a seat's pin to the middle of its rower at the catch. */
  const offsetToRower = -Math.sin((RACE.catchAngle * Math.PI) / 180) * g.inboard + 0.42 * g.ppm + g.scale;
  const centreOfSeat = (seat: number): number | null => {
    const pin = g.seats.get(seat);
    if (pin === undefined) return null;
    const x = stern + pin;
    return seat === 0 ? x : x + offsetToRower;
  };

  const crewButtonRows = crewSize(input.type) >= 2 ? 2 : 1;
  const crewButtonRow = RACE.crewButtonRow + (input.hasTimes ? RACE.crewTimeRow : 0);
  const crewButtonsHeight = RACE.crewButtonGap + crewButtonRows * crewButtonRow;
  const seatsSternToBow = [...g.seats.keys()].sort((a, b) => (g.seats.get(a) ?? 0) - (g.seats.get(b) ?? 0));

  const crewButtonTop = (seat: number): number => {
    const row = Math.max(seatsSternToBow.indexOf(seat), 0) % crewButtonRows;
    return height + RACE.crewButtonGap + row * crewButtonRow;
  };

  const xs = seatsSternToBow.map((seat) => centreOfSeat(seat) ?? 0);
  const gaps = xs.slice(0, Math.max(xs.length - crewButtonRows, 0)).map((x, i) => (xs[i + crewButtonRows] ?? x) - x);
  const crewButtonWidth = gaps.length > 0 ? Math.min(...gaps) - RACE.crewButtonGap : BOAT.crewSeatSpacing;

  const pin = (seat: number, up: boolean) => {
    const along = g.seats.get(seat);
    if (along === undefined) return null;
    return { x: stern + along, y: g.centreY + (up ? -1 : 1) * g.pinOffset };
  };

  return {
    geometry, crewing, showsTags, width, height, stern, centreOfSeat,
    crewButtonRows, crewButtonRow, crewButtonsHeight, seatsSternToBow, crewButtonTop, crewButtonWidth, pin,
  };
}
