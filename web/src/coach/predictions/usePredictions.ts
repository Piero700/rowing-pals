import { useEffect, useMemo, useState } from "react";
import type { Prediction } from "../../paceEngine";
import { computePredictions, type SquadPredictions } from "./computePredictions";
import { isoDay } from "./predictionHistory";
import type { PredictionRequest } from "./predictionWorker";
import type { RosterData } from "./rosterData";

/** Works out the predictions somewhere: a Web Worker in the browser, the same function inline where there is none.
 *  Aborting the signal must stop the work (a worker is terminated) and the runner may then reject. */
export type PredictionRunner = (data: RosterData, asOfs: Date[], signal: AbortSignal) => Promise<SquadPredictions>;

/** The runner for a page: a worker, or (no Worker, as in jsdom) the same computation on this thread. */
export const defaultRunner: PredictionRunner = (data, asOfs, signal) => {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => computePredictions(data, asOfs));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./predictionWorker.ts", import.meta.url), { type: "module" });
    const finish = () => { signal.removeEventListener("abort", onAbort); worker.terminate(); };
    const onAbort = () => { finish(); reject(new Error("Cancelled.")); };
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort);
    worker.onmessage = (event: MessageEvent<{ result?: SquadPredictions; error?: string }>) => {
      finish();
      if (event.data.error !== undefined) reject(new Error(event.data.error));
      else resolve(event.data.result ?? new Map());
    };
    worker.onerror = (event) => {
      finish();
      reject(new Error(event.message || "Predictions couldn't be worked out."));
    };
    const request: PredictionRequest = { data, asOfs };
    worker.postMessage(request);
  });
};

export interface PredictionsState {
  /** rower id → ISO day → prediction (null when it isn't one to show). Empty until the first answer. */
  predictions: Map<string, Map<string, Prediction | null>>;
  /** Why the last run failed; null otherwise. Never thrown. */
  error: string | null;
  /** True while a run is in flight. */
  pending: boolean;
  /** The roster the predictions (or the error) above were worked out for: null until a run has answered, so a page can hold
   *  its cards back from the first render with data until the first answer, not only while a run is in flight. */
  settledFor: RosterData | null;
}

/** Predictions for the roster on each day. At most one run is live: a newer one (or unmounting) aborts the older. */
export function usePredictions(
  data: RosterData | null,
  asOfs: Date[],
  runner: PredictionRunner = defaultRunner,
): PredictionsState {
  const [predictions, setPredictions] = useState<SquadPredictions>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [settledFor, setSettledFor] = useState<RosterData | null>(null);
  const key = asOfs.map(isoDay).join(",");
  // Days, not Date identities, decide when to run again.
  const days = useMemo(() => asOfs, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setError(null);
    if (data === null) {
      setPredictions(new Map());
      setPending(false);
      setSettledFor(null);
      return;
    }
    const controller = new AbortController();
    setPending(true);
    runner(data, days, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setPredictions(result);
        setSettledFor(data);
        setPending(false);
      },
      (e: unknown) => {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : String(e));
        setSettledFor(data);
        setPending(false);
      },
    );
    return () => controller.abort();
  }, [data, days, runner]);

  return { predictions, error, pending, settledFor };
}
