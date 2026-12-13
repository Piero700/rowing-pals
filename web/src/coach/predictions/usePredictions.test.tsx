import { vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { defaultRunner, usePredictions, type PredictionRunner } from "./usePredictions";
import type { RosterData } from "./rosterData";

const data: RosterData = {
  profiles: [{ id: "r1", gender: null } as RosterData["profiles"][number]],
  squads: [], totals: [], twoKs: [], privateDetails: {}, declaredBests: [],
  sessions: [{ id: "s", user_id: "r1", session_date: "2026-10-01", zone: "AN", rpe: 9,
    segments: [{ id: null, label: "main", position: 0, distance_m: 2000, time_ms: 420000, split_ms: 105000, rate: 32, rep_distance_m: null }] }],
};

test("usePredictionsRunsTheSameCodeWithoutAWorker", async () => {
  const { result } = renderHook(() => usePredictions(data, [new Date(2026, 9, 4)]));
  expect(result.current.predictions.size).toBe(0);
  await waitFor(() => expect(result.current.predictions.size).toBe(1));
  expect(result.current.pending).toBe(false);
  expect(result.current.predictions.get("r1")?.get("2026-10-04")?.anchor?.sessionIds).toEqual(["s"]);
});

test("usePredictionsIsEmptyWithoutData", () => {
  const { result } = renderHook(() => usePredictions(null, []));
  expect(result.current.predictions.size).toBe(0);
  expect(result.current.pending).toBe(false);
});

const day = [new Date(2026, 9, 4)];

test("workerErrorShowsAsErrorAndClearsOnTheNextGoodRun", async () => {
  let fail = true;
  const runner: PredictionRunner = async () => {
    if (fail) throw new Error("boom");
    return new Map();
  };
  const { result, rerender } = renderHook(({ d }) => usePredictions(d, day, runner), { initialProps: { d: data } });
  await waitFor(() => expect(result.current.error).toBe("boom"));
  expect(result.current.pending).toBe(false);
  fail = false;
  rerender({ d: { ...data } });
  await waitFor(() => expect(result.current.error).toBeNull());
  expect(result.current.pending).toBe(false);
});

test("supersededRequestIsCancelledAndItsResultIgnored", async () => {
  const signals: AbortSignal[] = [];
  const resolvers: ((m: Map<string, Map<string, null>>) => void)[] = [];
  const runner: PredictionRunner = (_d, _a, signal) => {
    signals.push(signal);
    return new Promise((resolve) => resolvers.push(resolve as never));
  };
  const { result, rerender } = renderHook(({ d }) => usePredictions(d, day, runner), { initialProps: { d: data } });
  rerender({ d: { ...data } });
  expect(signals[0].aborted).toBe(true);
  expect(signals[1].aborted).toBe(false);
  resolvers[0](new Map([["old", new Map()]]));
  resolvers[1](new Map([["new", new Map()]]));
  await waitFor(() => expect(result.current.predictions.has("new")).toBe(true));
  expect(result.current.predictions.has("old")).toBe(false);
});

test("unmountingAbortsTheRun", () => {
  let signal: AbortSignal | undefined;
  const runner: PredictionRunner = (_d, _a, s) => { signal = s; return new Promise(() => {}); };
  const { unmount } = renderHook(() => usePredictions(data, day, runner));
  expect(signal?.aborted).toBe(false);
  unmount();
  expect(signal?.aborted).toBe(true);
});

test("abortingTheDefaultRunnerTerminatesItsWorker", async () => {
  const workers: { terminate: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> }[] = [];
  vi.stubGlobal("Worker", class {
    terminate = vi.fn(); postMessage = vi.fn();
    constructor() { workers.push(this); }
  });
  try {
    const controller = new AbortController();
    const run = defaultRunner(data, day, controller.signal);
    expect(workers).toHaveLength(1);
    controller.abort();
    await expect(run).rejects.toThrow("Cancelled.");
    expect(workers[0].terminate).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
