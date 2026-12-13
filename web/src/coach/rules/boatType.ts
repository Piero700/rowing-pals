// Port of Core/Models/BoatType.swift (+ Rigging, BoatSeat, BoatSetup, SavedBoat): a boat's class
// (decisions 67, 77). Raw values are what `session_boats.boat_type` and `saved_boats.boat_type` hold.

export type BoatType = "1x" | "2x" | "2-" | "4-" | "4+" | "4x" | "4x+" | "8+";

/** BoatType.allCases, in the Swift declaration order. */
export const BOAT_TYPES: readonly BoatType[] = ["1x", "2x", "2-", "4-", "4+", "4x", "4x+", "8+"];

/** Core/Models/Rigging. */
export type Rigging = "stroke" | "bow" | "custom";

export const RIGGING_LABELS: Record<Rigging, string> = {
  stroke: "Stroke-rigged",
  bow: "Bow-rigged",
  custom: "Custom",
};

/** Core/Models/BoatSeat: seat 0 is the cox, 1 is bow. */
export interface BoatSeat {
  seat: number;
  userId: string;
}

/** Core/Models/BoatSetup. `sides` (one letter a seat, bow first) is kept only for custom rigging. */
export interface BoatSetup {
  type: BoatType;
  rigging: Rigging;
  sides: string | null;
}

export function boatSetup(type: BoatType, rigging: Rigging, sides: string | null = null): BoatSetup {
  return { type, rigging, sides: rigging === "custom" ? sides : null };
}

/** Core/Models/SavedBoat, as far as the rules need it. */
export interface SavedBoat {
  id: string;
  name: string;
  boatType: BoatType;
  rigging: Rigging;
  seats: BoatSeat[];
}

/** "4−", with a real minus sign, as the canvas writes it. */
export function label(type: BoatType): string {
  return type.replace(/-/g, "−");
}

/** Rowers, not counting a cox. */
export function rowers(type: BoatType): number {
  switch (type) {
    case "1x": return 1;
    case "2x":
    case "2-": return 2;
    case "4-":
    case "4+":
    case "4x":
    case "4x+": return 4;
    case "8+": return 8;
  }
}

export function isCoxed(type: BoatType): boolean {
  return type === "4+" || type === "4x+" || type === "8+";
}

/** Sculling boats have two oars each, so no sides and no rigging. */
export function isSculling(type: BoatType): boolean {
  return type === "1x" || type === "2x" || type === "4x" || type === "4x+";
}

/** Everyone in it, cox included. */
export function crewSize(type: BoatType): number {
  return rowers(type) + (isCoxed(type) ? 1 : 0);
}
