import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rosterData } from "../rowers/rowersFixtures";

const loadMembers = vi.fn();
const loadTerms = vi.fn();
const loadRosterData = vi.fn();
const attendanceReads = vi.fn();
vi.mock("../calendar/calendarService", () => ({ loadMembers: (...a: unknown[]) => loadMembers(...a), loadTerms: (...a: unknown[]) => loadTerms(...a) }));
vi.mock("../predictions/rosterData", () => ({ loadRosterData: (...a: unknown[]) => loadRosterData(...a) }));
vi.mock("../rowers/rowersService", () => ({ attendanceReads: (...a: unknown[]) => attendanceReads(...a) }));

import { compareTerms, loadCompare } from "./compareService";

const client = {} as SupabaseClient;
const period = { from: new Date(2026, 8, 10), to: new Date(2026, 9, 7) };
const now = new Date(2026, 9, 7, 14);

beforeEach(() => {
  loadMembers.mockReset().mockResolvedValue([]);
  loadTerms.mockReset().mockResolvedValue([]);
  loadRosterData.mockReset().mockResolvedValue(rosterData());
  attendanceReads.mockReset().mockResolvedValue({ practices: [], marks: [] });
});

describe("compareService", () => {
  it("readsTheRosterFromThePeriodsFirstDayAndAttendanceUpToNow", async () => {
    await loadCompare(client, "c-1", period, now);
    expect(loadRosterData).toHaveBeenCalledWith(client, "c-1", period.from);
    expect(attendanceReads).toHaveBeenCalledWith(client, "c-1", period.from, now, now);
  });

  it("theRosterReachesBackToTheEarliestPredictionButAttendanceKeepsToThePeriod", async () => {
    const earliest = new Date(2026, 7, 12);
    await loadCompare(client, "c-1", period, now, earliest);
    expect(loadRosterData).toHaveBeenCalledWith(client, "c-1", earliest);
    expect(attendanceReads).toHaveBeenCalledWith(client, "c-1", period.from, now, now);
    await loadCompare(client, "c-1", period, now, new Date(2026, 8, 20));
    expect(loadRosterData).toHaveBeenLastCalledWith(client, "c-1", period.from);
  });

  it("aFailedMembersReadFailsTheLoadSoNoCoxShowsAsARower", async () => {
    loadMembers.mockRejectedValue(new Error("members: permission denied"));
    await expect(loadCompare(client, "c-1", period, now)).rejects.toThrow("members: permission denied");
  });

  it("aFailedAttendanceReadIsCarriedNotHidden", async () => {
    attendanceReads.mockRejectedValue(new Error("practice_attendance: boom"));
    const result = await loadCompare(client, "c-1", period, now);
    expect(result.readsError).toBe("practice_attendance: boom");
    expect(result.reads.marks).toEqual([]);
  });

  it("aFailedTermsReadRejectsWithTheDatabasesMessage", async () => {
    loadTerms.mockRejectedValue(new Error("club_terms: permission denied"));
    await expect(compareTerms(client, "c-1")).rejects.toThrow("club_terms: permission denied");
  });
});
