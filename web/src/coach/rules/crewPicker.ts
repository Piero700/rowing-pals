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

/** Where a rower is in the list: can come, hasn't said, said they can't, or already in one of the session's boats. */
export type CandidateSection = "available" | "none" | "cant" | "boat";

/** One rower the picker offers for the chosen seat. */
export interface Candidate {
  member: ClubMember;
  section: CandidateSection;
  /** "Novice · Stroke side · 2k pred. 7:01". */
  detail: string;
  fits: boolean;
  /** A cox offered for a rowing seat: tagged **Cox** in the list (decision 78). */
  isCox: boolean;
  /** Why they can't be chosen: "Can’t make it · “Away”", "In W1 four". */
  blockedReason: string | null;
  /** Their seat in this boat already, if any. */
  currentSeat: number | null;
  /** Their predicted 2k in seconds, if there is one to show. */
  seconds: number | null;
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
  /** Who the session is for; null when it is for nobody in particular (a saved crew). */
  invited: ReadonlySet<string> | null;
  /** Who said they can make it; null when there are no answers to check. */
  available: ReadonlySet<string> | null;
  /** Who can't make it, with their reason if they gave one. */
  cant: ReadonlyMap<string, string | null>;
  /** What those who can make it added. */
  notes?: ReadonlyMap<string, string>;
  /** Rower → name of the other boat of this session they're already in. */
  otherBoats: ReadonlyMap<string, string>;
}

/** A rower's predicted 2k in seconds, only when it is one to show. */
const secondsOf = (info: RosterInfo | undefined): number | null =>
  (info?.prediction && isShowable(info.prediction) ? info.prediction.predictedTotalTimeSeconds ?? null : null);

/** "Novice · Stroke side · 2k pred. 7:01 · “First hour”". */
function detail(member: ClubMember, info: RosterInfo | undefined, note: string | undefined): string {
  const parts: string[] = [];
  if (info) parts.push(info.category.charAt(0).toUpperCase() + info.category.slice(1));
  if (member.side) parts.push(member.side === "both" ? "Both sides" : ROWING_SIDE_LABELS[member.side]);
  const time = predictedTime(secondsOf(info));
  if (time !== null) parts.push(`2k pred. ${time}`);
  if (note) parts.push(`“${note}”`);
  return parts.join(" · ");
}

/** Everyone the session is for (decision 130), for the chosen seat, best fit first. A rower who hasn't answered can be
 * chosen; one who said they can't, or who is in another boat, can't. */
export function candidates(draft: CrewDraft, inputs: CandidateInputs): Candidate[] {
  const seat = draft.selectedSeat;
  if (seat === null) return [];
  const seatSide = sideOf(draft, seat);
  const seatOf = new Map<string, number>();
  for (const [s, person] of draft.seats) if (!seatOf.has(person)) seatOf.set(person, s);
  const list: Candidate[] = [];
  for (const member of inputs.members) {
    const { id } = member;
    const other = inputs.otherBoats.get(id);
    const currentSeat = seatOf.get(id) ?? null;
    const cant = inputs.cant.has(id);
    const available = inputs.available === null || inputs.available.has(id);
    const answered = cant || (inputs.available !== null && available);
    if (inputs.invited !== null && !inputs.invited.has(id) && !answered && other === undefined && currentSeat === null) continue;
    const reason = inputs.cant.get(id);
    const info = inputs.roster.get(id);
    list.push({
      member,
      section: other !== undefined || currentSeat !== null ? "boat" : cant ? "cant" : available ? "available" : "none",
      detail: detail(member, info, inputs.notes?.get(id)),
      fits: BoatRules.suits(member.side, seat, seatSide),
      isCox: seat > 0 && member.side === "cox",
      blockedReason: other !== undefined ? `In ${other}` : cant ? "Can’t make it" + (reason ? ` · “${reason}”` : "") : null,
      currentSeat,
      seconds: secondsOf(info),
    });
  }
  return sortCandidates(list, "fit");
}

export type CandidateSort = "fit" | "twoK" | "name" | "side";
export const SORT_LABELS: Record<CandidateSort, string> = { fit: "Best fit", twoK: "2k", name: "Name", side: "Side" };

const SIDE_ORDER: (RowingSide | null)[] = ["stroke", "bow", "both", "cox", null];

/** In the order asked for. Best fit: those who suit the seat, then everyone else, then a cox for a rowing seat; the
 * fastest 2k first within each, and by name where that is the same. */
export function sortCandidates(list: readonly Candidate[], by: CandidateSort): Candidate[] {
  const fit = (c: Candidate) => (c.fits ? 0 : c.isCox ? 2 : 1);
  const twoK = (a: Candidate, b: Candidate) => {
    if (a.seconds === b.seconds) return 0;
    if (a.seconds === null) return 1;
    return b.seconds === null ? -1 : a.seconds - b.seconds;
  };
  const name = (a: Candidate, b: Candidate) => a.member.displayName.localeCompare(b.member.displayName, undefined, { sensitivity: "accent" });
  const order: Record<CandidateSort, (a: Candidate, b: Candidate) => number> = {
    fit: (a, b) => fit(a) - fit(b) || twoK(a, b),
    twoK,
    name: () => 0,
    side: (a, b) => SIDE_ORDER.indexOf(a.member.side) - SIDE_ORDER.indexOf(b.member.side) || twoK(a, b),
  };
  return [...list].sort((a, b) => order[by](a, b) || name(a, b));
}

/** The boat a new crew starts as, from who can come and isn't in a boat yet (decision 130). Nobody says whether they
 * scull, so a four is a quad when most of them have no rowing side in their profile. */
export function defaultType(free: readonly Pick<ClubMember, "side">[]): BoatType {
  const rowing = free.filter((m) => m.side !== "cox");
  const cox = rowing.length < free.length;
  const n = rowing.length;
  if (n >= 8 && cox) return "8+";
  if (n >= 4 && cox) return "4+";
  if (n >= 4) return rowing.filter((m) => m.side === null).length * 2 > n ? "4x" : "4-";
  return n >= 2 ? "2x" : "1x";
}

/** What a boat saved with no name is called: "Boat 1", or the next number not taken in its session. */
export function defaultName(taken: readonly string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()));
  let n = 1;
  while (used.has(`boat ${n}`)) n += 1;
  return `Boat ${n}`;
}

/** "Choose for seat 2 · stroke side"; null with no seat chosen. */
export function pickerTitle(draft: CrewDraft): string | null {
  if (draft.selectedSeat === null) return null;
  const title = BoatRules.seatTitle(draft.selectedSeat, draft.type);
  const base = `Choose for ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
  const side = sideOf(draft, draft.selectedSeat);
  return side ? `${base} · ${ROWING_SIDE_LABELS[side].toLowerCase()}` : base;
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

/** What stops a boat being saved; null when it can be. A crew kept to use again needs a name to find it by; any other
 * boat gets one (`defaultName`). */
export function problem(name: string, isCrew: boolean): string | null {
  return isCrew && name.trim() === "" ? "Give the crew a name to save it." : null;
}

/**
 * Rowers' "Crew a boat": those rowers who can be chosen come first, in the order given; everyone else
 * keeps the picker's order. A rower already seated or blocked stays where the picker put them.
 */
export function withFirst(list: readonly Candidate[], ids: readonly string[]): Candidate[] {
  if (ids.length === 0) return [...list];
  const wanted = (c: Candidate) => ids.includes(c.member.id) && c.currentSeat === null && c.blockedReason === null;
  const first = list.filter(wanted).sort((a, b) => ids.indexOf(a.member.id) - ids.indexOf(b.member.id));
  return [...first, ...list.filter((c) => !wanted(c))];
}
