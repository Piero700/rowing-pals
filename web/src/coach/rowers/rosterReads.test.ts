// The reads behind the roster's attendance and a rower's marks, with the calendar reads they build on mocked.
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceMark, Practice } from "../rules/calendarTypes";
import { practice } from "../rules/testFixtures";

const audiences = vi.fn();
const pagedIn = vi.fn();
const loadClubPractices = vi.fn();
const loadMarksFor = vi.fn();
const loadTerms = vi.fn();
vi.mock("../calendar/calendarService", async (original) => ({
  ...(await original<typeof import("../calendar/calendarService")>()),
  audiences: (...a: unknown[]) => audiences(...a),
  pagedIn: (...a: unknown[]) => pagedIn(...a),
  loadClubPractices: (...a: unknown[]) => loadClubPractices(...a),
  loadMarksFor: (...a: unknown[]) => loadMarksFor(...a),
  loadTerms: (...a: unknown[]) => loadTerms(...a),
}));

import { attendanceReads, clubTests, rosterAttendance, termMarks } from "./rowersService";

/** Wednesday 7 Oct 2026, 14:00. */
const now = new Date(2026, 9, 7, 14);

function workoutsClient(rows: unknown[], error: unknown = null) {
  const calls: string[] = [];
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "gte", "lte", "order"]) q[m] = (...a: unknown[]) => { calls.push(`${m}(${a.join(",")})`); return q; };
  q.range = (from: number, to: number) => Promise.resolve({ data: error ? null : rows.slice(from, to + 1), error });
  return { client: { from: (t: string) => { calls.push(`from(${t})`); return q; } } as unknown as SupabaseClient, calls };
}

const mark = (p: Practice, userId: string, m: AttendanceMark["mark"]): AttendanceMark => ({ practiceId: p.id, userId, mark: m, setBy: null, setAt: now });

beforeEach(() => {
  [audiences, pagedIn, loadClubPractices, loadMarksFor, loadTerms].forEach((f) => f.mockReset());
  audiences.mockResolvedValue({});
  pagedIn.mockResolvedValue([]);
  loadClubPractices.mockResolvedValue([]);
  loadMarksFor.mockResolvedValue([]);
  loadTerms.mockResolvedValue([]);
});

describe("rosterAttendance", () => {
  it("countsWorkoutsOnceTheirDayIsOverAndPracticeMarksAsMoreSets", async () => {
    const { client, calls } = workoutsClient([
      { id: "w1", workout_date: "2026-10-01" }, // over: counts for everyone it was for
      { id: "w2", workout_date: "2026-10-07" }, // today: only for who has posted
    ]);
    audiences.mockResolvedValue({ w1: new Set(["ann", "ben"]), w2: new Set(["ann", "ben"]) });
    pagedIn.mockResolvedValue([{ user_id: "ann", workout_id: "w1" }, { user_id: "ann", workout_id: "w2" }]);
    const past = practice(new Date(2026, 9, 3, 7), { id: "p1" });
    const cancelled = practice(new Date(2026, 9, 4, 7), { id: "p2", cancelled: true });
    const later = practice(new Date(2026, 9, 9, 7), { id: "p3" });
    loadClubPractices.mockResolvedValue([past, cancelled, later]);
    loadMarksFor.mockResolvedValue([mark(past, "ann", "late"), mark(past, "ben", "excused")]);

    const result = await rosterAttendance(client, "c-1", now);
    // Ann: w1 and w2 posted, plus Late at the practice. Ben: w1 not posted; Excused isn't counted.
    expect(result.get("ann")).toEqual({ attended: 3, set: 3 });
    expect(result.get("ben")).toEqual({ attended: 0, set: 1 });
    // Only the started, uncancelled practice's marks were read, over the last eight weeks.
    expect(loadMarksFor).toHaveBeenCalledWith(client, ["p1"]);
    expect(loadClubPractices).toHaveBeenCalledWith(client, "c-1", new Date(2026, 9, 7 - 56), now);
    expect(calls).toContain("gte(workout_date,2026-08-12)");
    expect(calls).toContain("lte(workout_date,2026-10-07)");
    expect(calls).toContain("eq(club_id,c-1)");
  });

  it("aFailedPracticeReadLeavesTheWorkoutsCounts", async () => {
    const { client } = workoutsClient([{ id: "w1", workout_date: "2026-10-01" }]);
    audiences.mockResolvedValue({ w1: new Set(["ann"]) });
    loadClubPractices.mockRejectedValue(new Error("no calendar yet"));
    expect((await rosterAttendance(client, "c-1", now)).get("ann")).toEqual({ attended: 0, set: 1 });
  });

  it("aFailedWorkoutReadThrowsSoThePageShowsNoAttendance", async () => {
    const { client } = workoutsClient([], { message: "permission denied" });
    await expect(rosterAttendance(client, "c-1", now)).rejects.toThrow("permission denied");
  });
});

describe("attendanceReads", () => {
  it("withResultsReadsEachLinkedSessionsPiecesWithAMissingSplitWorkedOut", async () => {
    const { client, calls } = workoutsClient([{ id: "w1", workout_date: "2026-10-01", title: "3 × 2k", pieces: [{ kind: "distance", value: 2000, reps: 3 }] }]);
    audiences.mockResolvedValue({ w1: new Set(["ann"]) });
    pagedIn.mockResolvedValue([{ id: "s1", user_id: "ann", workout_id: "w1", session_date: "2026-10-01",
      segments: [{ position: 0, label: "main", distance_m: 2000, time_ms: 410_000, split_ms: null, rate: 27, rep_distance_m: null }] }]);
    const reads = await attendanceReads(client, "c-1", new Date(2026, 8, 10), new Date(2026, 9, 7), "2026-10-07", now, true);
    expect(reads.workouts).toEqual([{ id: "w1", workoutDate: "2026-10-01", title: "3 × 2k",
      pieces: [{ kind: "distance", value: 2000, reps: 3, restMs: null, rateMin: null, rateMax: null, splitMs: null }] }]);
    expect(reads.linked).toEqual([{ userId: "ann", workoutId: "w1", segments: [{ sessionDate: "2026-10-01", position: 0, label: "main",
      distanceM: 2000, timeMs: 410_000, splitMs: 102_500, rate: 27, repDistanceM: null }] }]);
    expect(reads.posted.get("w1")).toEqual(new Set(["ann"]));
    expect(pagedIn.mock.calls[0][2]).toContain("segments(");
    expect(calls).toContain("gte(workout_date,2026-09-10)");
  });

  it("withoutResultsReadsOnlyWhoPosted", async () => {
    const { client } = workoutsClient([{ id: "w1", workout_date: "2026-10-01" }]);
    pagedIn.mockResolvedValue([{ user_id: "ann", workout_id: "w1" }]);
    const reads = await attendanceReads(client, "c-1", new Date(2026, 8, 10), now, "2026-10-07", now);
    expect(pagedIn.mock.calls[0][2]).toBe("user_id, workout_id");
    expect(reads.linked).toEqual([]);
  });
});

describe("termMarks", () => {
  const term = { id: "t1", name: "Michaelmas", startsOn: "2026-10-01", endsOn: "2026-12-12" };
  const client = {} as SupabaseClient;

  it("readsThisTermsMarksOfOneRowerOldestPracticeFirst", async () => {
    loadTerms.mockResolvedValue([term]);
    const first = practice(new Date(2026, 9, 2, 7), { id: "p1" });
    const second = practice(new Date(2026, 9, 5, 7), { id: "p2" });
    loadClubPractices.mockResolvedValue([second, first]);
    loadMarksFor.mockResolvedValue([mark(second, "ann", "absent"), mark(first, "ann", "present"), mark(first, "ben", "late")]);
    expect(await termMarks(client, "c-1", "ann", now)).toEqual({ marks: ["present", "absent"], span: "this term" });
    expect(loadClubPractices).toHaveBeenCalledWith(client, "c-1", new Date(2026, 9, 1), now);
  });

  it("withoutATermHoldingTodayItIsTheLastEightWeeks", async () => {
    loadTerms.mockResolvedValue([{ ...term, startsOn: "2026-01-05", endsOn: "2026-03-20" }]);
    expect((await termMarks(client, "c-1", "ann", now)).span).toBe("last 8 weeks");
    expect(loadClubPractices).toHaveBeenCalledWith(client, "c-1", new Date(2026, 9, 7 - 56), now);
  });

  it("marksThatCantBeReadAreNone", async () => {
    loadTerms.mockRejectedValue(new Error("no terms table"));
    loadClubPractices.mockRejectedValue(new Error("boom"));
    expect(await termMarks(client, "c-1", "ann", now)).toEqual({ marks: [], span: "last 8 weeks" });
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
