// Builders for the Fleet tests.
import type { DamageReport, FleetData, FleetItem, FleetUse } from "./fleetService";

export function item(id: string, name: string, o: Partial<FleetItem> = {}): FleetItem {
  return { id, kind: "boat", name, boatType: "8+", make: "Hughes", crewWeight: "75–85 kg", condition: "ok", conditionNote: null, outSince: null, position: 0, ...o };
}

export function report(id: string, itemId: string, createdAt: Date, o: Partial<DamageReport> = {}): DamageReport {
  return { id, itemId, reportedBy: "u-ann", what: "Bow rigger loose. A bolt is missing on the backstay.", photoPath: null, practiceId: null, createdAt, resolvedAt: null, resolution: null, ...o };
}

export function use(itemId: string, startsAt: Date, o: Partial<FleetUse> = {}): FleetUse {
  return { itemId, boatId: `b-${itemId}-${startsAt.getTime()}`, boatName: "M1 eight", sessionId: "ws-1", practiceId: "pr-1", eventId: null, startsAt, title: "UT2 paddle", ...o };
}

export function fleetData(o: Partial<FleetData> = {}): FleetData {
  return { items: [], openReports: [], uses: [], names: new Map([["u-ann", "Ann Ash"]]), practiceTitles: new Map(), ...o };
}
