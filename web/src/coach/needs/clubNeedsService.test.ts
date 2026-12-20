import { beforeEach, describe, expect, test, vi } from "vitest";
import { at, practice } from "../rules/testFixtures";
import type { FeeNeedLine } from "../payments/feeNeeds";
import type { RaceNeedLine } from "../races/raceModel";
import { loadClubNeeds } from "./clubNeedsService";
import { TODAY, weekData } from "./testData";

const fees = [{ key: "fee-overdue:f1", kind: "feeOverdue", feeId: "f1", title: "Membership", count: 1, text: "t", action: "remind", actionLabel: "Remind the 1", to: "/payments/f1", userIds: ["a"], stamp: "s" }] as FeeNeedLine[];
const race = { key: "raceEntriesClosing:e1", kind: "raceEntriesClosing", eventId: "e1", name: "Head", text: "t", stamp: "s", fixLabel: "Open entries", link: "/races/e1?tab=entries", day: "2027-01-16", boatIds: [], rowerIds: [] } as RaceNeedLine;
const item = (id: string, name: string) => ({ id, kind: "boat", name, boatType: null, make: null, crewWeight: null, condition: "attention", conditionNote: null, outSince: null, position: 0 });
const report = (id: string, itemId: string, createdAt: Date) => ({ id, itemId, reportedBy: null, what: "w", photoPath: null, practiceId: null, createdAt, resolvedAt: null, resolution: null });

const loaders = vi.hoisted(() => ({
  fees: vi.fn(), races: vi.fn(), fleet: vi.fn(), safety: vi.fn(),
}));
vi.mock("../payments/feeNeeds", () => ({ loadFeeNeedLines: loaders.fees }));
vi.mock("../races/raceService", () => ({ loadRaceNeedLines: loaders.races }));
vi.mock("../fleet/fleetService", () => ({ loadFleet: loaders.fleet }));
vi.mock("../safety/safetyNeeds", () => ({ loadSafetyNeedLines: loaders.safety }));

describe("loadClubNeeds", () => {
  beforeEach(() => {
    for (const fn of Object.values(loaders)) fn.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  test("aPartThatFailsOrIsMissingGivesNoLinesAndTheRestStillShow", async () => {
    loaders.fees.mockResolvedValue(fees);
    loaders.races.mockRejectedValue(new Error("boom"));
    loaders.fleet.mockResolvedValue(null);
    loaders.safety.mockResolvedValue(null);
    const outing = practice(at(2026, 12, 19, 7), { activity: "water" });
    const data = weekData({ nextWeek: { practices: [outing], audiences: {}, responses: {} } });
    const lines = await loadClubNeeds({} as never, "c-1", data, TODAY);
    expect(lines.map((l) => l.kind)).toEqual(["feeOverdue"]);
    expect(loaders.safety).toHaveBeenCalledWith({}, "c-1", [expect.objectContaining({ id: outing.id, comingIds: [], audienceIds: [] })], expect.any(Function), TODAY);
    expect(loaders.safety.mock.calls[0][2][0]).not.toHaveProperty("squadIds");
  });

  test("noOutingsAskSafetyForNothing", async () => {
    loaders.fees.mockResolvedValue([]);
    loaders.races.mockResolvedValue([race]);
    loaders.fleet.mockResolvedValue({ items: [item("i1", "Wensum")], openReports: [report("r1", "i1", at(2026, 12, 12))], uses: [], names: new Map(), practiceTitles: new Map() });
    const lines = await loadClubNeeds({} as never, "c-1", weekData(), TODAY);
    expect(lines.map((l) => l.kind)).toEqual(["raceEntriesClosing", "damage"]);
    expect(loaders.safety).not.toHaveBeenCalled();
  });
});
