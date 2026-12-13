import { describe, expect, it } from "vitest";
import type { Prediction } from "../../paceEngine";
import type { SquadPredictions } from "../predictions/computePredictions";
import type { RosterData } from "../predictions/rosterData";
import { makeRower } from "./makeRower";

// Wednesday 7 Oct 2026, 14:00 local; the club's weeks start on Monday.
const asOf = new Date(2026, 9, 7, 14);

const data = (o: Partial<RosterData> = {}): RosterData => ({
  profiles: [
    { id: "ann", display_name: "Ann", avatar_path: "a.jpg", category: "novice", gender: "F", is_private: true, is_coach: null,
      weekly_target_m: 70_000, created_at: "2026-01-01T09:00:00Z" },
  ],
  squads: [
    { id: "q1", name: "Novices", memberIds: ["ann"] },
    { id: "q2", name: "Other", memberIds: ["ben"] },
  ],
  totals: [
    { user_id: "ann", day: "2026-10-05", distance_m: 10_000, session_count: 1 }, // Monday: this week
    { user_id: "ann", day: "2026-10-03", distance_m: 12_000, session_count: 1 }, // last week
    { user_id: "ben", day: "2026-10-06", distance_m: 99_000, session_count: 5 },
  ],
  sessions: [
    { user_id: "ann", id: "s1", session_date: "2026-10-06", zone: "UT2", rpe: 8, segments: [] },
    { user_id: "ann", id: "s2", session_date: "2026-09-20", zone: "UT2", rpe: 5, segments: [] },
    { user_id: "ben", id: "s3", session_date: "2026-10-06", zone: "UT2", rpe: 10, segments: [] },
  ],
  twoKs: [
    { user_id: "ann", distance_key: "2k", distance_m: 2000, time_ms: 440_000, split_ms: 110_000, set_at: "2026-05-01" },
    { user_id: "ann", distance_key: "2k", distance_m: 2000, time_ms: 425_200, split_ms: 106_300, set_at: "2026-09-01" },
    { user_id: "ben", distance_key: "2k", distance_m: 2000, time_ms: 400_000, split_ms: 100_000, set_at: "2026-09-01" },
  ],
  privateDetails: {},
  declaredBests: [],
  ...o,
});

const predicted = (flags: string[] = [], seconds = 439.6): Prediction =>
  ({
    flags, predictedTotalTimeSeconds: seconds, predictedTotalTimeRangeSeconds: 8.7,
    diagnostics: { twoKEquivalentByTier: {}, twoKEquivalentFormatted: null, spreadSeconds: 0, tiersRepresented: 0, warnings: [] },
  }) as unknown as Prediction;

const answers = (p: Prediction | null): SquadPredictions => new Map([["ann", new Map([["2026-10-07", p]])]]);

describe("makeRower", () => {
  it("buildsTheCardFromTheRosterRead", () => {
    const p = predicted();
    const card = makeRower(data(), answers(p), "ann", asOf, "monday");
    expect(card).toMatchObject({
      id: "ann", displayName: "Ann", avatarPath: "a.jpg", category: "novice", gender: "F", isPrivate: true, isCoach: false,
      squadNames: ["Novices"], squadIds: ["q1"], weeklyTargetM: 70_000,
      // Only this rower's, only this week's.
      weekMetres: 10_000, weekSessions: 1,
      // Their last session was Monday; today is Wednesday.
      daysSinceSession: 2,
      twoKBestMs: 425_200,
      prediction: p,
      flags: [],
      // Two days have ended: 20,000 m due, 10,000 rowed.
      shortfallM: 10_000,
    });
  });

  it("noPredictionForTheDayReadsAsNone", () => {
    expect(makeRower(data(), new Map(), "ann", asOf, "monday").prediction).toBeNull();
    expect(makeRower(data(), answers(null), "ann", asOf, "monday").prediction).toBeNull();
    // A different day's answer isn't today's.
    const other: SquadPredictions = new Map([["ann", new Map([["2026-10-06", predicted()]])]]);
    expect(makeRower(data(), other, "ann", asOf, "monday").prediction).toBeNull();
  });

  it("flagsComeFromTheEngineAndTheCalendar", () => {
    const quiet = data({ totals: [{ user_id: "ann", day: "2026-09-20", distance_m: 5_000, session_count: 1 }] });
    const card = makeRower(quiet, answers(predicted(["elevated_recent_effort"])), "ann", asOf, "monday");
    expect(card.daysSinceSession).toBe(17);
    // Ratings: 8 in the last 7 days, 5 eighteen days ago: 8 against a 6.5 month.
    expect(card.flags).toEqual([
      { type: "noRecentSession", days: 17 },
      { type: "elevatedEffort", percentAbove: 23 },
    ]);
  });

  it("aRowerWithNoSessionsAtAllHasNoDaysSince", () => {
    const empty = data({ totals: [], twoKs: [], sessions: [] });
    const card = makeRower(empty, new Map(), "ann", asOf, "monday");
    expect(card).toMatchObject({ weekMetres: 0, weekSessions: 0, daysSinceSession: null, twoKBestMs: null });
    // Their account is over ten days old and older than the window: flagged as 60+ days.
    expect(card.flags).toEqual([{ type: "noRecentSession", days: null }]);
  });

  it("theWeekStartsOnTheClubsDay", () => {
    // With Sunday starts the week began on 4 Oct: the Saturday session (3 Oct) is still last week, Monday's is in.
    const card = makeRower(data(), new Map(), "ann", asOf, "sunday");
    expect(card.weekMetres).toBe(10_000);
    expect(card.shortfallM).toBe(20_000);
  });

  it("anUnknownRowerIsAnError", () => {
    expect(() => makeRower(data(), new Map(), "nobody", asOf, "monday")).toThrow("That rower isn't in your club.");
  });
});
