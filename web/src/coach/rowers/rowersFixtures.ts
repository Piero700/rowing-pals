// Shared by the Rowers tests: a small club read as of Wednesday 7 Oct 2026 (weeks start on Monday).
import type { Prediction } from "../../paceEngine";
import type { SquadPredictions } from "../predictions/computePredictions";
import type { RosterData } from "../predictions/rosterData";

export const ASOF = new Date(2026, 9, 7, 14);

export const ann = "ann";
export const ben = "ben";

/** Ann: 22 km this week in 3 sessions against 70 km, a 7:05.2 PB, rates effort. Ben: nothing since 20 September. */
export function rosterData(o: Partial<RosterData> = {}): RosterData {
  return {
    profiles: [
      { id: ann, display_name: "Ann Archer", avatar_path: null, category: "novice", gender: "F", is_private: true, is_coach: null,
        weekly_target_m: 70_000, created_at: "2026-01-01T09:00:00Z" },
      { id: ben, display_name: "Ben Brook", avatar_path: null, category: "senior", gender: "M", is_private: false, is_coach: null,
        weekly_target_m: 60_000, created_at: "2026-01-01T09:00:00Z" },
    ],
    squads: [
      { id: "q1", name: "Novices", memberIds: [ann] },
      { id: "q2", name: "Seniors", memberIds: [ben] },
    ],
    totals: [
      { user_id: ann, day: "2026-10-05", distance_m: 12_000, session_count: 2 },
      { user_id: ann, day: "2026-10-06", distance_m: 10_000, session_count: 1 },
      { user_id: ann, day: "2026-09-28", distance_m: 30_000, session_count: 3 },
      { user_id: ben, day: "2026-09-20", distance_m: 5_000, session_count: 1 },
    ],
    sessions: [
      { user_id: ann, id: "s1", session_date: "2026-10-06", zone: "UT2", rpe: 8, segments: [{ id: "g1", label: "main", position: 0, distance_m: 10_000, time_ms: 2_400_000, split_ms: 120_000, rate: 20, rep_distance_m: null }] },
      { user_id: ann, id: "s2", session_date: "2026-09-29", zone: "AT", rpe: 5, segments: [{ id: "g2", label: "main", position: 0, distance_m: 6_000, time_ms: 1_500_000, split_ms: 125_000, rate: 24, rep_distance_m: null }] },
    ],
    twoKs: [{ user_id: ann, distance_key: "2k", distance_m: 2000, time_ms: 425_200, split_ms: 106_300, set_at: "2026-09-01" }],
    privateDetails: {},
    declaredBests: [],
    ...o,
  };
}

export const prediction = (seconds = 421, range = 4.2, flags: string[] = []): Prediction =>
  ({
    flags, predictedTotalTimeSeconds: seconds, predictedTotalTimeRangeSeconds: range,
    diagnostics: { twoKEquivalentByTier: {}, twoKEquivalentFormatted: null, spreadSeconds: 0, tiersRepresented: 0, warnings: [] },
  }) as unknown as Prediction;

/** Predictions for 2026-10-07, as `usePredictions` returns them. */
export const predictions = (entries: Record<string, Prediction | null>): SquadPredictions =>
  new Map(Object.entries(entries).map(([id, p]) => [id, new Map([["2026-10-07", p]])]));
