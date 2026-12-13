import { renderHook, waitFor } from "@testing-library/react";
import { usePredictions } from "./usePredictions";
import type { RosterData } from "./rosterData";

const data: RosterData = {
  profiles: [{ id: "r1", gender: null } as RosterData["profiles"][number]],
  squads: [], totals: [], twoKs: [], privateDetails: {}, declaredBests: [],
  sessions: [{ id: "s", user_id: "r1", session_date: "2026-10-01", zone: "AN", rpe: 9,
    segments: [{ id: null, label: "main", position: 0, distance_m: 2000, time_ms: 420000, split_ms: 105000, rate: 32, rep_distance_m: null }] }],
};

test("usePredictionsRunsTheSameCodeWithoutAWorker", async () => {
  const { result } = renderHook(() => usePredictions(data, [new Date(2026, 9, 4)]));
  expect(result.current.size).toBe(0);
  await waitFor(() => expect(result.current.size).toBe(1));
  expect(result.current.get("r1")?.get("2026-10-04")?.anchor?.sessionIds).toEqual(["s"]);
});

test("usePredictionsIsEmptyWithoutData", () => {
  const { result } = renderHook(() => usePredictions(null, []));
  expect(result.current.size).toBe(0);
});
