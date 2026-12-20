// Builders for the Payments tests: made-up fees and people.
import type { Fee, FeeMember, PaymentsData, PayPerson, PaySquad } from "./feeTypes";

export function member(userId: string, o: Partial<FeeMember> = {}): FeeMember {
  return {
    userId, status: "owed", duePence: 12000, paidPence: 0, paidOn: null, method: null, saysPaidAt: null, saysPaidHow: null, remindedAt: null, ...o,
  };
}

export function fee(o: Partial<Fee> = {}): Fee {
  return {
    id: "f-1", title: "Membership 2026/27", kind: "group", audience: "club", amountPence: 12000, dueOn: "2026-12-11", howToPay: null,
    canPayInParts: false, places: null, signupBy: null, closedAt: null, raceEventId: null, raceName: null, createdAt: "2026-10-01T09:00:00Z",
    squadIds: [], peopleIds: [], items: [], members: [], orders: [], ...o,
  };
}

export const person = (id: string, name: string, o: Partial<PayPerson> = {}): PayPerson => ({ id, name, isRower: true, squadIds: [], inClub: true, ...o });

export function payData(fees: Fee[], people: PayPerson[], squads: PaySquad[] = [], myId = "me"): PaymentsData {
  return { fees, people: new Map(people.map((p) => [p.id, p])), squads, myId };
}
