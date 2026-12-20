import type { MyFee } from "./feeRules";

/** A fee for tests: a £120 group fee for the whole club, due 11 Dec, that the rower owes. */
export const fee = (change: Partial<MyFee> = {}): MyFee => ({
  id: "f1",
  title: "Membership 2026/27",
  kind: "group",
  audience: "club",
  amountPence: 12000,
  dueOn: "2026-12-11",
  howToPay: "Bank transfer, reference your name + SUBS\nSort code on the noticeboard",
  canPayInParts: false,
  places: null,
  signupBy: null,
  closed: false,
  raceEventId: null,
  forMe: true,
  mine: { status: "owed", duePence: 12000, paidPence: 0, paidOn: null, saysPaidHow: null },
  taken: null,
  ...change,
});
