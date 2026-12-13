import { describe, expect, it } from "vitest";
import { rowerDetail } from "./rowerDetail";
import { ASOF, ann, ben, rosterData } from "./rowersFixtures";

describe("rowerDetail", () => {
  it("weeklyMetresRunOldestFirstEndingThisWeekOfOneRower", () => {
    const d = rowerDetail(rosterData(), ann, ASOF, "monday");
    expect(d.weekStarts).toHaveLength(8);
    expect(d.weekStarts[7]).toEqual(new Date(2026, 9, 5));
    expect(d.weeklyMetres).toEqual([0, 0, 0, 0, 0, 0, 30_000, 22_000]);
    // Ben's 5 km is not Ann's.
    expect(rowerDetail(rosterData(), ben, ASOF, "monday").weeklyMetres.reduce((a, b) => a + b, 0)).toBe(5_000);
  });

  it("theWeeksStartOnTheClubsDay", () => {
    const d = rowerDetail(rosterData(), ann, ASOF, "sunday");
    expect(d.weekStarts[7]).toEqual(new Date(2026, 9, 4));
  });

  it("zoneMixIsTheLastFourWeeksOfZonedErgMetres", () => {
    const d = rowerDetail(rosterData(), ann, ASOF, "monday");
    expect(d.zoneMix.map((z) => [z.zone, Math.round(z.share * 100)])).toEqual([["UT2", 63], ["UT1", 0], ["AT", 38], ["TR", 0], ["AN", 0]]);
    // A session 28 days or more back is out.
    const old = rosterData();
    old.sessions[1].session_date = "2026-09-09";
    expect(rowerDetail(old, ann, ASOF, "monday").zoneMix.filter((z) => z.share > 0).map((z) => z.zone)).toEqual(["UT2"]);
    // Nobody zoned: nothing to show.
    expect(rowerDetail(rosterData(), ben, ASOF, "monday").zoneMix).toEqual([]);
  });

  it("effortIsPerWeekWithTheMonthAndWeekAverages", () => {
    const d = rowerDetail(rosterData(), ann, ASOF, "monday");
    expect(d.weeklyEffort).toEqual([null, null, null, null, null, null, 5, 8]);
    expect(d.monthEffort).toBe(6.5);
    expect(d.recentEffort).toBe(8);
    expect(rowerDetail(rosterData(), ben, ASOF, "monday")).toMatchObject({ monthEffort: null, recentEffort: null });
  });
});
