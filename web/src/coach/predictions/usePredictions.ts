import { useEffect, useMemo, useState } from "react";
import { computePredictions, type SquadPredictions } from "./computePredictions";
import { isoDay } from "./predictionHistory";
import type { PredictionRequest } from "./predictionWorker";
import type { RosterData } from "./rosterData";

/** Works out the predictions somewhere: a Web Worker in the browser, the same function inline where there is none. */
export type PredictionRunner = (data: RosterData, asOfs: Date[]) => Promise<SquadPredictions>;

/** The runner for a page: the worker, or (no Worker, as in jsdom) the same computation on this thread. */
export const defaultRunner: PredictionRunner = (data, asOfs) => {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => computePredictions(data, asOfs));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./predictionWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ result?: SquadPredictions; error?: string }>) => {
      worker.terminate();
      if (event.data.error !== undefined) reject(new Error(event.data.error));
      else resolve(event.data.result ?? new Map());
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "Predictions couldn't be worked out."));
    };
    const request: PredictionRequest = { data, asOfs };
    worker.postMessage(request);
  });
};

/** rower id → ISO day → prediction (null when it isn't one to show). Empty until the worker has answered; a failure is
 *  thrown from the render so the page's error boundary shows it. */
export function usePredictions(
  data: RosterData | null,
  asOfs: Date[],
  runner: PredictionRunner = defaultRunner,
): SquadPredictions {
  const [result, setResult] = useState<SquadPredictions>(() => new Map());
  const [error, setError] = useState<Error | null>(null);
  const key = asOfs.map(isoDay).join(",");
  // Days, not Date identities, decide when to run again.
  const days = useMemo(() => asOfs, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (data === null) {
      setResult(new Map());
      return;
    }
    let current = true;
    runner(data, days).then(
      (predictions) => { if (current) setResult(predictions); },
      (e: unknown) => { if (current) setError(e instanceof Error ? e : new Error(String(e))); },
    );
    return () => { current = false; };
  }, [data, days, runner]);

  if (error !== null) throw error;
  return result;
}
