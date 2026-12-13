// Port of the pure parts of Features/Coaching/Boats/CrewBoatViewModel.swift (decisions 67, 70, 74, 87):
// who the crewing picker offers, and what choosing, swapping and changing the boat does to the crew.
// The drafts are immutable: every function returns the next one.

import type { ClubMember, RowerCategory, RowingSide, WaterSession } from "./calendarTypes";
import { ROWING_SIDE_LABELS } from "./calendarTypes";
import type { BoatSetup, BoatType, Rigging } from "./boatType";
import { boatSetup, isSculling, rowers } from "./boatType";
import * as BoatRules from "./boatRules";
import { predictedTime } from "./crewRules";
import { time as clockTime, weekdayShort } from "./calendarRules";
import type { Prediction } from "../../paceEngine";
import { isShowable } from "../predictions/predictionHistory";

/** The crew being edited: type, rigging (+ custom sides), seat → rower, and the seat the picker is for. */
export interface CrewDraft {
  type: BoatType;
  rigging: Rigging;
  /** Custom rigging's sides, bow first ("SBBS"); null otherwise. */
  sides: string | null;
  seats: ReadonlyMap<number, string>;
  selectedSeat: number | null;
}

export function newCrewDraft(type: BoatType = "4-", rigging: Rigging = "stroke"): CrewDraft {
  return { type, rigging, sides: null, seats: new Map(), selectedSeat: null };
}

export const setupOf = (d: CrewDraft): BoatSetup => boatSetup(d.type, d.rigging, d.sides);

/** The side of a seat in this draft's boat. */
export const sideOf = (d: CrewDraft, seat: number): RowingSide | null => BoatRules.side(seat, setupOf(d));

/** One rower the picker offers for the chosen seat. */
export interface Candidate {
  member: ClubMember;
  /** "Novice · Stroke side · 2k pred. 7:01". */
  detail: string;
  fits: boolean;
  /** A cox offered for a rowing seat: tagged **Cox** in the list (decision 78). */
  isCox: boolean;
  /** Why they can't be chosen: "Can’t make it · “Away”", "In W1 four". */
  blockedReason: string | null;
  /** Their seat in this boat already, if any. */
  currentSeat: number | null;
}

/** What the picker knows about a club member from the roster. */
export interface RosterInfo {
  category: RowerCategory;
  /** Their prediction for the practice's day; only a showable one gives a time. */
  prediction: Prediction | null;
}

export interface CandidateInputs {
  members: readonly ClubMember[];
  roster: ReadonlyMap<string, RosterInfo>;
  /** Who said they can make it; null when there are no answers to check. */
  available: ReadonlySet<string> | null;
  /** Who can't make it, with their reason if they gave one. */
  cant: ReadonlyMap<string, string | null>;
  /** Rower → name of the other boat of this session they're already in. */
  otherBoats: ReadonlyMap<string, string>;
}

/** "Novice · Stroke side · 2k pred. 7:01". */
function detail(member: ClubMember, roster: ReadonlyMap<string, RosterInfo>): string {
  const parts: string[] = [];
  const info = roster.get(member.id);
  if (info) parts.push(info.category.charAt(0).toUpperCase() + info.category.slice(1));
  if (member.side) parts.push(member.side === "both" ? "Both sides" : ROWING_SIDE_LABELS[member.side]);
  if (info?.prediction && isShowable(info.prediction)) {
    const time = predictedTime(info.prediction.predictedTotalTimeSeconds);
    if (time !== null) parts.push(`2k pred. ${time}`);
  }
  return parts.join(" · ");
}

/**
 * Who the picker offers for the chosen seat: not in this boat first, then those who can be chosen, then
 * those who Fit (coxes first for the cox seat), then by name.
 */
export function candidates(draft: CrewDraft, inputs: CandidateInputs): Candidate[] {
  const seat = draft.selectedSeat;
  if (seat === null) return [];
  const seatSide = sideOf(draft, seat);
  const seatOf = new Map<string, number>();
  for (const [s, person] of draft.seats) if (!seatOf.has(person)) seatOf.set(person, s);
  const list: Candidate[] = [];
  for (const member of inputs.members) {
    let blocked: string | null = null;
    const other = inputs.otherBoats.get(member.id);
    if (other !== undefined) {
      blocked = `In ${other}`;
    } else if (inputs.cant.has(member.id)) {
      const reason = inputs.cant.get(member.id);
      blocked = "Can’t make it" + (reason ? ` · “${reason}”` : "");
    } else if (inputs.available !== null && !inputs.available.has(member.id)) {
      continue;
    }
    list.push({
      member,
      detail: detail(member, inputs.roster),
      fits: BoatRules.suits(member.side, seat, seatSide),
      isCox: seat > 0 && member.side === "cox",
      blockedReason: blocked,
      currentSeat: seatOf.get(member.id) ?? null,
    });
  }
  return list.sort((a, b) => {
    if ((a.currentSeat === null) !== (b.currentSeat === null)) return a.currentSeat === null ? -1 : 1;
    if ((a.blockedReason === null) !== (b.blockedReason === null)) return a.blockedReason === null ? -1 : 1;
    if (a.fits !== b.fits) return a.fits ? -1 : 1;
    return a.member.displayName.localeCompare(b.member.displayName, undefined, { sensitivity: "accent" });
  });
}

/** "Choose for seat 2 · stroke side"; null with no seat chosen. */
export function pickerTitle(draft: CrewDraft): string | null {
  if (draft.selectedSeat === null) return null;
  const title = BoatRules.seatTitle(draft.selectedSeat, draft.type);
  const base = `Choose for ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
  const side = sideOf(draft, draft.selectedSeat);
  return side ? `${base} · ${ROWING_SIDE_LABELS[side].toLowerCase()}` : base;
}

/** "4 haven’t answered yet" under the picker; null when nobody is waiting. `n` is how many haven't answered. */
export function unansweredNote(n: number): string | null {
  if (n <= 0) return null;
  return `Only rowers who said they can make it are offered. ${n} ${n === 1 ? "hasn’t" : "haven’t"} answered yet.`;
}

/** How many haven't answered: not available, not "can't", not in another boat. Null with no answers to check. */
export function unansweredCount(inputs: Pick<CandidateInputs, "members" | "available" | "cant" | "otherBoats">): number | null {
  if (inputs.available === null) return null;
  const available = inputs.available;
  return inputs.members.filter((m) => !available.has(m.id) && !inputs.cant.has(m.id) && !inputs.otherBoats.has(m.id)).length;
}

const firstEmptySeat = (type: BoatType, seats: ReadonlyMap<number, string>): number | undefined =>
  BoatRules.seats(type).find((s) => !seats.has(s));

/**
 * Seats `person` in the chosen seat; someone already in this boat swaps places with whoever was there. Then
 * the next empty seat is chosen.
 */
export function choose(draft: CrewDraft, person: string): CrewDraft {
  const seat = draft.selectedSeat;
  if (seat === null) return draft;
  const seats = new Map(draft.seats);
  let previousSeat: number | undefined;
  for (const [s, p] of draft.seats) if (p === person) { previousSeat = s; break; }
  const displaced = draft.seats.get(seat);
  seats.set(seat, person);
  if (previousSeat !== undefined && previousSeat !== seat) {
    if (displaced === undefined) seats.delete(previousSeat);
    else seats.set(previousSeat, displaced);
  }
  return { ...draft, seats, selectedSeat: firstEmptySeat(draft.type, seats) ?? seat };
}

/** Empties the chosen seat. */
export function empty(draft: CrewDraft): CrewDraft {
  if (draft.selectedSeat === null || !draft.seats.has(draft.selectedSeat)) return draft;
  const seats = new Map(draft.seats);
  seats.delete(draft.selectedSeat);
  return { ...draft, seats };
}

/** Hold and drag (tap then tap on the web): the two seats swap whoever is in them. */
export function swap(draft: CrewDraft, a: number, b: number): CrewDraft {
  if (a === b) return draft;
  const seats = new Map(draft.seats);
  const first = draft.seats.get(a);
  const second = draft.seats.get(b);
  if (second === undefined) seats.delete(a); else seats.set(a, second);
  if (first === undefined) seats.delete(b); else seats.set(b, first);
  return { ...draft, seats };
}

/** A new boat type: seats it no longer has are emptied, and custom sides start from the standard rig. */
export function changeType(draft: CrewDraft, type: BoatType): CrewDraft {
  const kept = BoatRules.seatsFittingInto([...draft.seats].map(([seat, userId]) => ({ seat, userId })), type);
  const seats = new Map<number, string>();
  for (const k of kept) if (!seats.has(k.seat)) seats.set(k.seat, k.userId);
  const selectedSeat =
    draft.selectedSeat !== null && !BoatRules.seats(type).includes(draft.selectedSeat) ? null : draft.selectedSeat;
  const sides = draft.rigging === "custom" ? (isSculling(type) ? null : BoatRules.standardSides(type, "stroke")) : draft.sides;
  return { ...draft, type, seats, selectedSeat, sides };
}

/**
 * Stroke-rigged, bow-rigged or custom (decision 74). Choosing Custom starts from the rig the boat had; any
 * other rigging drops the custom sides.
 */
export function changeRigging(draft: CrewDraft, rigging: Rigging): CrewDraft {
  if (rigging === draft.rigging) return draft;
  if (rigging === "custom") {
    const sides =
      draft.sides !== null && draft.sides.length === rowers(draft.type)
        ? draft.sides
        : BoatRules.standardSides(draft.type, draft.rigging === "bow" ? "bow" : "stroke");
    return { ...draft, rigging, sides };
  }
  return { ...draft, rigging, sides: null };
}

/** ⇄: this seat's oar goes to the other side, and the rigging becomes custom. */
export function flip(draft: CrewDraft, seat: number): CrewDraft {
  const flipped = BoatRules.flipping(seat, setupOf(draft));
  return { ...draft, rigging: "custom", sides: flipped.sides };
}

/** "Available Sat 07:00" (the picker's caption), or null without answers to check. */
export function availabilityCaption(session: Pick<WaterSession, "startsAt"> | null, hasAnswers: boolean): string | null {
  if (!session || !hasAnswers) return null;
  const day = weekdayShort(session.startsAt).toLowerCase();
  return `Available ${day.charAt(0).toUpperCase()}${day.slice(1)} ${clockTime(session.startsAt)}`;
}

/** What stops a boat being saved: "Give the boat a name."; null when it can be. */
export function problem(name: string): string | null {
  return name.trim() === "" ? "Give the boat a name." : null;
}

/**
 * Compare's "Crew a boat with these": those rowers who can be chosen come first, in the order given; everyone else
 * keeps the picker's order. A rower already seated or blocked stays where the picker put them.
 */
export function withFirst(list: readonly Candidate[], ids: readonly string[]): Candidate[] {
  if (ids.length === 0) return [...list];
  const wanted = (c: Candidate) => ids.includes(c.member.id) && c.currentSeat === null && c.blockedReason === null;
  const first = list.filter(wanted).sort((a, b) => ids.indexOf(a.member.id) - ids.indexOf(b.member.id));
  return [...first, ...list.filter((c) => !wanted(c))];
}
