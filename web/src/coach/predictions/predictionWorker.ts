// The Web Worker: thin on purpose, it only calls computePredictions (tested directly).
import { computePredictions } from "./computePredictions";
import type { RosterData } from "./rosterData";

export interface PredictionRequest {
  data: RosterData;
  asOfs: Date[];
}

self.onmessage = (event: MessageEvent<PredictionRequest>) => {
  try {
    self.postMessage({ result: computePredictions(event.data.data, event.data.asOfs) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
