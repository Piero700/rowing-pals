// Made-up erg session data the results tests share.
import type { Prediction } from "../../paceEngine/prediction";
import type { RosterData } from "../predictions/rosterData";
import type { CoachWorkout, WorkoutPiece } from "../rules/calendarTypes";
import type { NotepadScore } from "../rules/notepadRules";

const people: [string, string][] = [["dan", "Dan Dale"], ["ben", "Ben Brook"], ["ann", "Ann Archer"], ["cat", "Cat Cole"], ["zed", "Zed Outsider"]];

export const members = () => people.map(([id, displayName]) => ({ id, displayName, side: null, gender: null, category: null }));
export const rosterData = (): RosterData => ({
  profiles: people.map(([id, name]) => ({ id, display_name: name, avatar_path: null, category: "senior", gender: "F", is_private: false, is_coach: null, weekly_target_m: 0, created_at: "2026-01-01T09:00:00Z" })),
  squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [],
});

export const piece = (o: Partial<WorkoutPiece> = {}): WorkoutPiece =>
  ({ kind: "distance", value: 500, reps: 4, restMs: 120_000, rateMin: 26, rateMax: 28, splitMs: 102_000, ...o });
export const workout = (o: Partial<CoachWorkout> = {}): CoachWorkout =>
  ({ id: "w1", clubId: "c-1", title: "4 × 500m", workoutDate: "2026-12-14", startTime: "06:30:00", zone: "UT2", pieces: [piece()], audience: "club", ...o });
export const test2k = (o: Partial<CoachWorkout> = {}) => workout({ title: "2k test", testKey: "2k", pieces: [], ...o });

export const seg = (position: number, splitMs: number, distanceM = 500) =>
  ({ sessionDate: "2026-12-14", position, label: "main", distanceM, timeMs: splitMs * (distanceM / 500), splitMs, rate: 27, repDistanceM: null });
export const score = (o: Partial<NotepadScore>): NotepadScore => ({
  workoutId: "w1", userId: "ann", pieceIndex: 0, splitMs: 100_000, timeMs: null, distanceM: null, rate: null, satOut: false,
  source: "typed", splits500Ms: null, ...o,
});

const showable = (total: number) => ({ confidenceScore: "High", predictedTotalTimeSeconds: total, targetDistanceM: 2000 }) as Prediction;
/** Ann predicts 7:00, Ben 7:20, Cat and Dan nothing. */
export const runner = async (_d: RosterData, asOfs: Date[]) => {
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const line = (p: Prediction | null) => new Map<string, Prediction | null>(asOfs.map((d) => [day(d), p]));
  return new Map([["ann", line(showable(420))], ["ben", line(showable(440))], ["cat", line(null)], ["dan", line(null)]]);
};
