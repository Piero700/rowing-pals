// Port of DesignSystem/RaceBoatGeometry.swift: where everything in a race-graphic boat goes (decision 113), worked out
// from the real shell: its length and beam, how far apart the seats are, and whether it carries a cox. Every boat is
// drawn at one scale (RACE.pointsPerMetre; the crewing screen's larger crewPointsPerMetre), so an eight is longer than
// a four. The crew sits in the middle: the bow deck is a little longer (15%) than the stern part behind the cockpit,
// and in a coxed boat the stern part holds the cox, so both ends are the same length.

import { RACE, TAG_SIZES } from "../../tokens";
import type { TagSize } from "../../tokens";
import type { BoatType } from "../../rules/boatType";
import { crewSize, isCoxed, isSculling, rowers } from "../../rules/boatType";

/** The cockpit runs from this far sternwards of stroke's pin to this far bowwards of bow's pin (metres). */
const COCKPIT_STERNWARD = 1.05;
const COCKPIT_BOWWARD = 0.45;
const BREAKWATER = 0.3;
/** The cox sits this far sternwards of where the cockpit starts. */
const COX_BACK = 0.9;
/** The bow deck over the stern part, in a boat without a cox. */
const BOW_DECK_SHARE = 1.15;

/** The real shell in metres: overall length, beam, and seat spacing. */
function shell(type: BoatType): { length: number; beam: number; gap: number } {
  switch (type) {
    case "1x": return { length: 8.2, beam: 0.28, gap: 0 };
    case "2x":
    case "2-": return { length: 9.9, beam: 0.38, gap: 1.5 };
    case "4-":
    case "4x": return { length: 13.2, beam: 0.48, gap: 1.45 };
    case "4+":
    case "4x+": return { length: 13.7, beam: 0.48, gap: 1.45 };
    case "8+": return { length: 17.7, beam: 0.58, gap: 1.35 };
  }
}

export interface RaceBoatGeometry {
  type: BoatType;
  /** The hull's length and half its drawn width. */
  length: number;
  halfBeam: number;
  /** Each seat's pin along the hull from the stern, in points (0 is the cox). */
  seats: ReadonlyMap<number, number>;
  /** The pin out from the centre line; the oar outboard and inboard of the pin; the blade. */
  pinOffset: number;
  outboard: number;
  inboard: number;
  bladeLength: number;
  /** How much the crew and lines are scaled from the eight-sized defaults. */
  scale: number;
  /** The hull's centre line from the top of the panel. */
  centreY: number;
  /** Points per metre of real boat. */
  ppm: number;
  /** The boat with water at both ends: the drawing is at least this wide. */
  boatWidth: number;
  /** The first row of tags, just under the lower blades. */
  tagTop: number;
  /** The cockpit's ends along the hull, from the stern, in points. */
  cockpit: { low: number; high: number };
  /** The breakwater's point, bowwards of the cockpit. */
  breakwaterTip: number;
}

export function raceBoatGeometry(type: BoatType, ppm: number = RACE.pointsPerMetre): RaceBoatGeometry {
  const sh = shell(type);
  const count = rowers(type);
  const coxed = isCoxed(type);
  const span = (count - 1) * sh.gap + COCKPIT_STERNWARD + COCKPIT_BOWWARD + BREAKWATER;
  const rest = sh.length - span;
  const sternPart = coxed ? rest / 2 : rest / (1 + BOW_DECK_SHARE);
  const stroke = sternPart + COCKPIT_STERNWARD;
  const seats = new Map<number, number>();
  for (let index = 0; index < count; index += 1) seats.set(count - index, (stroke + sh.gap * index) * ppm);
  if (coxed) seats.set(0, (sternPart - COX_BACK) * ppm);

  const halfBeam = (sh.beam / 2) * ppm * RACE.beamExaggeration;
  const pinOffset = Math.max(halfBeam + RACE.pinPastHull, RACE.pinOut * ppm);
  const sculls = isSculling(type);
  const outboard = (sculls ? 2.0 : 2.6) * ppm;
  const inboard = (sculls ? 0.88 : 1.15) * ppm;
  const bladeLength = (sculls ? 0.45 : 0.55) * ppm;
  const reach = (outboard + bladeLength) * Math.cos((RACE.catchAngle * Math.PI) / 180);
  const centreY = RACE.topWater + pinOffset + reach;

  const pins = Array.from({ length: count }, (_, i) => seats.get(i + 1) ?? 0);
  const low = Math.min(...pins) - COCKPIT_STERNWARD * ppm;
  const high = Math.max(...pins) + COCKPIT_BOWWARD * ppm;

  return {
    type,
    length: sh.length * ppm,
    halfBeam,
    seats,
    pinOffset,
    outboard,
    inboard,
    bladeLength,
    scale: ppm / RACE.figureScaleBase,
    centreY,
    ppm,
    boatWidth: sh.length * ppm + RACE.margin * 2,
    tagTop: centreY * 2 - RACE.tagGap,
    cockpit: { low, high },
    breakwaterTip: high + BREAKWATER * ppm,
  };
}

/** The panel's height down to the bottom of the water: under the blades, or under the tags. */
export function raceBoatHeight(g: RaceBoatGeometry, tagRows: number, size: TagSize = TAG_SIZES.normal): number {
  if (tagRows <= 0) return g.centreY * 2 - RACE.topWater / 2;
  return g.tagTop + (tagRows - 1) * size.step + size.height + RACE.tagBottomWater;
}

/** Tag rows for a crew: three for fives and eights, two for pairs and fours, one for a single. */
export function tagRows(crew: number): number {
  return crew >= 5 ? 3 : crew >= 2 ? 2 : 1;
}

/** Tag rows for a boat type's crew (cox included). */
export function tagRowsFor(type: BoatType): number {
  return tagRows(crewSize(type));
}
