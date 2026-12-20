// What the Payments page reads (decision 137). Money is whole pence; days are "YYYY-MM-DD"; times are ISO strings.
// Tables: docs/migrations/2026-12-20-club-management.sql, section 2.

export type FeeKind = "group" | "signup" | "pick";
export type FeeAudience = "club" | "squads" | "people";
export type FeeStatus = "owed" | "says_paid" | "part_paid" | "paid" | "waived" | "declined";

/** One thing on a kit order. `sizes` is empty for one size. */
export interface FeeItem {
  id: string;
  name: string;
  pricePence: number;
  sizes: string[];
  position: number;
}

/** One person on a fee. */
export interface FeeMember {
  userId: string;
  status: FeeStatus;
  duePence: number;
  paidPence: number;
  paidOn: string | null;
  method: string | null;
  saysPaidAt: string | null;
  saysPaidHow: string | null;
  remindedAt: string | null;
}

/** One line of someone's kit order. `size` is "" for one size. */
export interface FeeOrderLine {
  userId: string;
  itemId: string;
  size: string;
  quantity: number;
}

export interface Fee {
  id: string;
  title: string;
  kind: FeeKind;
  audience: FeeAudience;
  /** Each; null for a kit order. */
  amountPence: number | null;
  dueOn: string | null;
  howToPay: string | null;
  canPayInParts: boolean;
  places: number | null;
  /** Sign up by, or the day a kit order closes. */
  signupBy: string | null;
  closedAt: string | null;
  raceEventId: string | null;
  /** The race's name, for a race's entry fee. */
  raceName: string | null;
  createdAt: string;
  squadIds: string[];
  /** People added by name, and a race's crews. */
  peopleIds: string[];
  items: FeeItem[];
  members: FeeMember[];
  orders: FeeOrderLine[];
}

/** A club member, as the page names and counts them. */
export interface PayPerson {
  id: string;
  name: string;
  /** Coaches who don't row are never counted as owing unless added by name (decision 129). */
  isRower: boolean;
  squadIds: string[];
  /** False for someone who has left but still has rows on a fee. */
  inClub: boolean;
}

export interface PaySquad {
  id: string;
  name: string;
  memberIds: string[];
}

export interface PaymentsData {
  fees: Fee[];
  people: Map<string, PayPerson>;
  squads: PaySquad[];
  /** The signed-in admin; "" if unknown. */
  myId: string;
}

/** What a new fee or a changed one sends to save_fee. */
export interface FeeDraft {
  title: string;
  kind: FeeKind;
  amountPence: number | null;
  dueOn: string | null;
  howToPay: string;
  canPayInParts: boolean;
  places: number | null;
  signupBy: string | null;
  squadIds: string[];
  items: { id: string | null; name: string; pricePence: number; sizes: string[] }[];
}

/** The treasurer's buttons, as set_fee_member names them. */
export type MemberAction = "paid" | "part_paid" | "waived" | "confirm" | "not_yet" | "undo";
