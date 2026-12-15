// Port of Core/Services/BoatRules.swift: how a boat is laid out (decision 67), free of the network.
// Seats are numbered from bow: seat 1 is bow, the highest is stroke, 0 is the cox. In a stroke-rigged
// sweep boat the stroke's oar is on stroke side and the seats alternate; bow-rigged is the other way
// round. Sculling boats have no sides.

import { addDays } from "./calendarRules";
import type { RowingSide, WaterSession } from "./calendarTypes";
import { ROWING_SIDE_LABELS } from "./calendarTypes";
import type { BoatSeat, BoatSetup, BoatType, Rigging, SavedBoat } from "./boatType";
import { firstName as firstOf } from "./names";
import { boatSetup, isCoxed, isSculling, label, RIGGING_LABELS, rowers } from "./boatType";

const range = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

/** Every seat from bow to stroke, then the cox's. */
export function seats(type: BoatType): number[] {
  return [...range(1, rowers(type)), ...(isCoxed(type) ? [0] : [])];
}

/** Every seat from stern to bow, as a boat on its side reads left to right (decisions 82, 88). */
export function seatsSternToBow(type: BoatType): number[] {
  return [...(isCoxed(type) ? [0] : []), ...range(1, rowers(type)).reverse()];
}

/** The sides of a standard rig, bow first: "BSBS" for a stroke-rigged four. */
export function standardSides(type: BoatType, rigging: Rigging): string {
  return range(1, rowers(type))
    .map((seat) => {
      const sameParityAsStroke = (rowers(type) - seat) % 2 === 0;
      const strokeSide = rigging === "bow" ? !sameParityAsStroke : sameParityAsStroke;
      return strokeSide ? "S" : "B";
    })
    .join("");
}

function sidesOf(setup: BoatSetup): string {
  return setup.rigging === "custom"
    ? (setup.sides ?? standardSides(setup.type, "stroke"))
    : standardSides(setup.type, setup.rigging);
}

/** The side a seat's oar is on; null for a sculling boat or the cox. */
export function side(ofSeat: number, setup: BoatSetup): RowingSide | null {
  if (isSculling(setup.type) || ofSeat <= 0 || ofSeat > rowers(setup.type)) return null;
  const letters = sidesOf(setup);
  if (ofSeat - 1 >= letters.length) return null;
  return letters[ofSeat - 1] === "S" ? "stroke" : "bow";
}

/** The setup with one seat's oar on the other side: the boat becomes custom (decision 74). */
export function flipping(seat: number, setup: BoatSetup): BoatSetup {
  if (isSculling(setup.type) || seat <= 0 || seat > rowers(setup.type)) return setup;
  const letters = sidesOf(setup).split("");
  letters[seat - 1] = letters[seat - 1] === "S" ? "B" : "S";
  return boatSetup(setup.type, "custom", letters.join(""));
}

/** The line under a boat's name: "Stroke-rigged", "Custom", "Sculls". */
/** A boat's name, or "Untitled 4−" before it has one. */
export function boatTitle(name: string, type: BoatType): string {
  return name.trim() === "" ? `Untitled ${label(type)}` : name;
}

export function riggingLine(setup: BoatSetup): string {
  return isSculling(setup.type) ? "Sculls" : RIGGING_LABELS[setup.rigging];
}

/** "Bow", "2", "Stroke", "Cox"; a single's one seat is "Sculler". */
export function seatName(seat: number, type: BoatType): string {
  if (seat === 0) return "Cox";
  if (rowers(type) === 1) return "Sculler";
  if (seat === rowers(type)) return "Stroke";
  if (seat === 1) return "Bow";
  return `${seat}`;
}

/** The seat's mark in the drawing: "B", "2", "S", "C". */
export function seatMark(seat: number, type: BoatType): string {
  if (seat === 0) return "C";
  if (rowers(type) === 1) return "1";
  if (seat === rowers(type)) return "S";
  if (seat === 1) return "B";
  return `${seat}`;
}

/** "Cox", "Stroke", "Bow" under those seats of a boat on its side; nothing under the others or in a single. */
export function role(seat: number, type: BoatType): string | null {
  if (seat === 0) return "Cox";
  if (rowers(type) <= 1) return null;
  if (seat === rowers(type)) return "Stroke";
  if (seat === 1) return "Bow";
  return null;
}

/** "Seat 2", "Stroke seat", "Bow seat", "Cox". */
export function seatTitle(seat: number, type: BoatType): string {
  switch (seatName(seat, type)) {
    case "Cox": return "Cox";
    case "Sculler": return "Seat";
    case "Stroke": return "Stroke seat";
    case "Bow": return "Bow seat";
    default: return `Seat ${seat}`;
  }
}

/** "You’re at stroke in", "You’re in seat 2 in", "You’re coxing" (with the send-push alert). */
export function seatPhrase(seat: number, type: BoatType): string {
  if (seat === 0) return "You’re coxing";
  if (rowers(type) === 1) return "You’re in";
  if (seat === rowers(type)) return "You’re at stroke in";
  if (seat === 1) return "You’re at bow in";
  return `You’re in seat ${seat} in`;
}

const sameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * The Feed's boats (decision 79): today's whose session hasn't ended; once they're all over, tomorrow's.
 * Nothing further ahead. Keeps the order given.
 */
export function feedBoats<Item>(items: readonly Item[], session: (item: Item) => Pick<WaterSession, "startsAt" | "endsAt">, now: Date): Item[] {
  const unfinished = items.filter((i) => session(i).endsAt.getTime() > now.getTime());
  const today = unfinished.filter((i) => sameLocalDay(session(i).startsAt, now));
  if (today.length > 0) return today;
  const tomorrow = addDays(now, 1);
  return unfinished.filter((i) => sameLocalDay(session(i).startsAt, tomorrow));
}

/**
 * Whether someone who rows `side` suits a seat on `seatSide` (either suits anyone who rows; a cox suits no
 * rowing side, decision 78).
 */
export function fits(rows: RowingSide | null, seatSide: RowingSide | null): boolean {
  if (rows === "cox") return false;
  if (seatSide === null || rows === null) return true;
  return rows === "both" || rows === seatSide;
}

/**
 * Whether the picker marks someone **Fits** for `seat`: a cox for the cox seat (seat 0), and a rower on the
 * seat's side for a sweep seat. Sculling seats mark nobody (decision 78).
 */
export function suits(rows: RowingSide | null, seat: number, seatSide: RowingSide | null): boolean {
  if (seat === 0) return rows === "cox";
  if (seatSide === null || rows === null) return false;
  return fits(rows, seatSide);
}

/** "Usually stroke side" for someone seated on their other side; null otherwise (a cox gets `seatNote`'s tag). */
export function offSideNote(rows: RowingSide | null, seatSide: RowingSide | null): string | null {
  if (rows === null || seatSide === null || rows === "both" || rows === "cox" || rows === seatSide) return null;
  return `Usually ${ROWING_SIDE_LABELS[rows].toLowerCase()}`;
}

/**
 * The tag under someone seated in a boat: **Cox** for a cox in a rowing seat (decision 78), else "Usually
 * stroke side" when they're on their other side; null when they suit the seat.
 */
export function seatNote(rows: RowingSide | null, seat: number, seatSide: RowingSide | null): string | null {
  if (seat > 0 && rows === "cox") return ROWING_SIDE_LABELS.cox;
  return offSideNote(rows, seatSide);
}

/** "Piero" from "Piero Ciobanu"; "?" with no name. */
export function firstName(name: string | null | undefined): string {
  if (name === null || name === undefined) return "?";
  return firstOf(name);
}

/** Stroke to bow, then the cox: "Piero, Tom, Joe, Marcus · cox Kate". */
export function crewLine(boatSeats: readonly BoatSeat[], names: ReadonlyMap<string, string>): string {
  const rowing = boatSeats
    .filter((s) => s.seat > 0)
    .sort((a, b) => b.seat - a.seat)
    .map((s) => firstName(names.get(s.userId)));
  let text = rowing.join(", ");
  const cox = boatSeats.find((s) => s.seat === 0);
  if (cox) text += `${text === "" ? "" : " · "}cox ${firstName(names.get(cox.userId))}`;
  return text;
}

/**
 * Adding a saved boat to a session (decision 70): "All 4 available", "Lucy can’t make it: swap them after
 * adding", "Joe is already in M1 four". `available` is null when the session has no practice or race
 * answers to check against.
 */
export function savedBoatCheck(
  boat: Pick<SavedBoat, "seats">,
  names: ReadonlyMap<string, string>,
  available: ReadonlySet<string> | null,
  cant: ReadonlySet<string>,
  seatedIn: ReadonlyMap<string, string>,
): { text: string; isProblem: boolean } {
  const people = boat.seats.map((s) => s.userId);
  const clash = people.find((p) => seatedIn.has(p));
  if (clash !== undefined) return { text: `${firstName(names.get(clash))} is already in ${seatedIn.get(clash)}`, isProblem: true };
  const missing = people.find((p) => cant.has(p));
  if (missing !== undefined) return { text: `${firstName(names.get(missing))} can’t make it: swap them after adding`, isProblem: true };
  if (available !== null) {
    const unanswered = people.find((p) => !available.has(p));
    if (unanswered !== undefined) return { text: `${firstName(names.get(unanswered))} hasn’t said they can make it`, isProblem: true };
  }
  if (available === null) return { text: `${people.length} in the crew`, isProblem: false };
  return { text: people.length === 1 ? "Available" : `All ${people.length} available`, isProblem: false };
}

/** The seats a crew keeps when its boat type changes: seats past the new boat's end, or a cox in a boat without one, are emptied. */
export function seatsFittingInto(boatSeats: readonly BoatSeat[], type: BoatType): BoatSeat[] {
  return boatSeats.filter((s) => (s.seat === 0 ? isCoxed(type) : s.seat <= rowers(type)));
}
