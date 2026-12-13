import { describe, expect, it, vi } from "vitest";
import type { MonthData } from "../calendar/calendarTypes";
import { at, practice } from "../rules/testFixtures";
import { loadShareWeeks } from "./shareWeekData";

const loadMonth = vi.fn();
vi.mock("../calendar/calendarService", () => ({ loadMonth: (...a: unknown[]) => loadMonth(...a) }));

const month = (o: Partial<MonthData>): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 1), to: at(2026, 12, 1), practices: [], practiceAudiences: {}, responses: {}, events: [],
  eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: { b: "Novice women", a: "Novice men" }, ...o,
});

describe("loadShareWeeks", () => {
  it("readsOneMonthWhenBothWeeksAreInIt", async () => {
    loadMonth.mockReset().mockResolvedValue(month({}));
    const data = await loadShareWeeks({} as never, "c", at(2026, 11, 10));
    expect(loadMonth).toHaveBeenCalledTimes(1);
    expect(data.thisWeek).toEqual(at(2026, 11, 9));
    expect(data.squads.map((s) => s.name)).toEqual(["Novice men", "Novice women"]);
  });

  it("readsTheNextMonthToo_andDropsRowsBothReadsHold", async () => {
    const shared = practice(at(2026, 11, 30, 7));
    const later = practice(at(2026, 12, 3, 7));
    loadMonth.mockReset()
      .mockResolvedValueOnce(month({ practices: [shared] }))
      .mockResolvedValueOnce(month({ practices: [shared, later] }));
    const data = await loadShareWeeks({} as never, "c", at(2026, 11, 26));
    expect(loadMonth).toHaveBeenCalledTimes(2);
    expect(loadMonth.mock.calls[1][2]).toEqual(new Date(2026, 11, 1));
    expect(data.practices.map((p) => p.id)).toEqual([shared.id, later.id]);
  });
});
