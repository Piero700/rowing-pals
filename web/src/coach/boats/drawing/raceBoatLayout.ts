// The sizes and positions of a whole drawing: the part of RaceBoatDrawing.swift that is arithmetic (its width and
// height, its tags, and where a seat's person is across it).

import { RACE, TAG_SIZES } from "../../tokens";
import type { TagSize } from "../../tokens";
import type { BoatType } from "../../rules/boatType";
import { rowers } from "../../rules/boatType";
import type { RaceBoatGeometry } from "./raceBoatGeometry";
import { raceBoatGeometry, raceBoatHeight, tagRowsFor } from "./raceBoatGeometry";

export interface RaceBoatLayoutInput {
  type: BoatType;
  /** Overrides the scale (the crewing screen's fitted one); otherwise crewing is 34, the rest 22. */
  pointsPerMetre?: number;
  crewing?: boolean;
  /** The viewer's seat: no tags for a single that is theirs. */
  highlightSeat?: number | null;
  /** The strip's width: the boat sits in the middle of at least this much water. */
  minWidth?: number;
}

export interface RaceBoatLayout {
  geometry: RaceBoatGeometry;
  crewing: boolean;
  /** Tags under the boat, except for a single that's yours. */
  showsTags: boolean;
  tagSize: TagSize;
  tagRows: number;
  /** The widest a tag can be without touching the next one in its row. */
  tagWidthMax: number;
  width: number;
  height: number;
  /** Where the hull's stern is across the drawing. */
  stern: number;
  /** Where the seat's person is across the drawing, to open the strip on them; null for no such seat. */
  centreOfSeat(seat: number): number | null;
  /** Seats from stern to bow, in the order their tags go down the rows. */
  seatsSternToBow: number[];
  /** A seat's rigger pin, above the hull (`up`) or below it. */
  pin(seat: number, up: boolean): { x: number; y: number } | null;
}

export function raceBoatLayout(input: RaceBoatLayoutInput): RaceBoatLayout {
  const crewing = input.crewing ?? false;
  const geometry = raceBoatGeometry(input.type, input.pointsPerMetre ?? (crewing ? RACE.crewPointsPerMetre : RACE.pointsPerMetre));
  const g = geometry;
  const showsTags = crewing || !(rowers(input.type) === 1 && input.highlightSeat === 1);
  const tagSize = crewing ? TAG_SIZES.crewing : TAG_SIZES.normal;
  const tagRows = tagRowsFor(input.type);
  const width = Math.max(g.boatWidth, input.minWidth ?? 0);
  const height = raceBoatHeight(g, showsTags ? tagRows : 0, tagSize);
  const stern = (width - g.length) / 2;

  /** From a seat's pin to the middle of its rower at the catch. */
  const offsetToRower = -Math.sin((RACE.catchAngle * Math.PI) / 180) * g.inboard + 0.42 * g.ppm + g.scale;
  const centreOfSeat = (seat: number): number | null => {
    const pin = g.seats.get(seat);
    if (pin === undefined) return null;
    const x = stern + pin;
    return seat === 0 ? x : x + offsetToRower;
  };

  const seatsSternToBow = [...g.seats.keys()].sort((a, b) => (g.seats.get(a) ?? 0) - (g.seats.get(b) ?? 0));

  // Tags in one row belong to seats `tagRows` apart.
  const xs = seatsSternToBow.map((seat) => centreOfSeat(seat) ?? 0);
  const gaps = xs.slice(0, Math.max(xs.length - tagRows, 0)).map((x, i) => (xs[i + tagRows] ?? x) - x);
  const tagWidthMax = (gaps.length > 0 ? Math.min(...gaps) : width) - RACE.tagGap;

  const pin = (seat: number, up: boolean) => {
    const along = g.seats.get(seat);
    if (along === undefined) return null;
    return { x: stern + along, y: g.centreY + (up ? -1 : 1) * g.pinOffset };
  };

  return {
    geometry, crewing, showsTags, tagSize, tagRows, tagWidthMax, width, height, stern, centreOfSeat, seatsSternToBow, pin,
  };
}
