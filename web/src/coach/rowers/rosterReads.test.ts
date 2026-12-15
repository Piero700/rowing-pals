// The reads behind the roster's attendance and a rower's marks, with the calendar reads they build on mocked.
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceMark, Practice } from "../rules/calendarTypes";
import { practice } from "../rules/testFixtures";

const loadClubPractices = vi.fn();
const loadMarksFor = vi.fn();
const loadTerms = vi.fn();
vi.mock("../calendar/calendarService", async (original) => ({
  ...(await original<typeof import("../calendar/calendarService")>()),
  loadClubPractices: (...a: unknown[]) => loadClubPractices(...a),
  loadMarksFor: (...a: unknown[]) => loadMarksFor(...a),
  loadTerms: (...a: unknown[]) => loadTerms(...a),
}));

import { attendanceReads, clubTests } from "./rowersService";

/** Wednesday 7 Oct 2026, 14:00. */
const now = new Date(2026, 9, 7, 14);

const mark = (p: Practice, userId: string, m: AttendanceMark["mark"]): AttendanceMark => ({ practiceId: p.id, userId, mark: m, setBy: null, setAt: now });

beforeEach(() => {
  [loadClubPractices, loadMarksFor, loadTerms].forEach((f) => f.mockReset());
  loadClubPractices.mockResolvedValue([]);
  loadMarksFor.mockResolvedValue([]);
  loadTerms.mockResolvedValue([]);
});

describe("attendanceReads", () => {
  const client = {} as SupabaseClient;
  const from = new Date(2026, 8, 10);

  it("readsTheRegistersOfTheSessionsThatHaveStarted", async () => {
    const done = practice(new Date(2026, 9, 2, 7), { id: "p1" });
    const off = practice(new Date(2026, 9, 3, 7), { id: "p2", cancelled: true });
    loadClubPractices.mockResolvedValue([done, off]);
    loadMarksFor.mockResolvedValue([mark(done, "ann", "present")]);
    const reads = await attendanceReads(client, "c-1", from, now, now);
    expect(reads.practices.map((p) => p.id)).toEqual(["p1"]);
    expect(loadMarksFor).toHaveBeenCalledWith(client, ["p1"]);
    expect(reads.marks).toHaveLength(1);
  });

  it("aFailedReadThrowsSoNobodyShowsWithNoSessions", async () => {
    loadClubPractices.mockRejectedValue(new Error("practices: boom"));
    await expect(attendanceReads(client, "c-1", from, now, now)).rejects.toThrow("practices: boom");
  });
});

describe("clubTests", () => {
  const read = (rows: unknown[] | null, error: unknown = null) => {
    const q: Record<string, unknown> = { select: () => q, eq: () => Promise.resolve({ data: rows, error }) };
    return { from: () => q } as unknown as SupabaseClient;
  };

  it("putsDistanceTestsFirstThenTimedTestsShortestFirst", async () => {
    const rows = [
      { id: "a", label: "20min", distance_m: null, duration_ms: 1_200_000 },
      { id: "b", label: "3k", distance_m: 3000, duration_ms: null },
      { id: "c", label: "30s", distance_m: null, duration_ms: 30_000 },
      { id: "d", label: "750m", distance_m: 750, duration_ms: null },
    ];
    expect((await clubTests(read(rows), "c-1")).map((t) => t.label)).toEqual(["750m", "3k", "30s", "20min"]);
  });

  it("aFailedReadIsNoClubTests", async () => {
    expect(await clubTests(read(null, { message: "no table" }), "c-1")).toEqual([]);
  });
});
