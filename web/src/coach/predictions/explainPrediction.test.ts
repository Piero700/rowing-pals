import { describe, expect, test } from "vitest";
import { defaultEngineConfig, makeSessionInput, type Prediction } from "../../paceEngine";
import { explainPrediction, explanationText } from "./explainPrediction";

const TODAY = new Date(2026, 11, 14, 15);
const piece = (id: string, date: Date, o: { volumeOnly?: boolean } = {}) =>
  makeSessionInput({ id, date, distanceM: 6000, tag: "UT2", timeS: 1500, ...o });
const predicted = (band: string): Prediction => ({ confidenceScore: band, anchor: null }) as unknown as Prediction;

describe("explainPrediction", () => {
  test("countsTheErgPiecesWithinTheEnginesWindowAndSaysFirstAndLastDay", () => {
    const history = [
      piece("old", new Date(2026, 5, 1)),
      piece("sixtyDaysAgo", new Date(2026, 9, 15)),
      piece("edge", new Date(2026, 10, 14)),
      piece("justOutside", new Date(2026, 10, 13)),
      piece("a", new Date(2026, 10, 15)),
      piece("b", new Date(2026, 10, 20)),
      piece("c", new Date(2026, 11, 14)),
      piece("warm", new Date(2026, 11, 1), { volumeOnly: true }),
      piece("future", new Date(2026, 11, 20)),
    ];
    const e = explainPrediction(predicted("High"), history, TODAY);
    expect(e.pieces).toBe(4);
    expect(e.from).toEqual(new Date(2026, 10, 14));
    expect(e.to).toEqual(new Date(2026, 11, 14));
    expect(e.sessionIds).toEqual(["edge", "a", "b", "c"]);
    expect(e.band).toBe("High");
    expect(e.rough).toBe(false);
  });

  test("onlyLowPopulationEstimateAndInsufficientDataAreRough", () => {
    const rough = (b: string) => explainPrediction(predicted(b), [], TODAY).rough;
    expect([rough("High"), rough("Medium"), rough("Low"), rough("Population Estimate"), rough("Insufficient Data")])
      .toEqual([false, false, true, true, true]);
  });

  test("theThreeCopies", () => {
    const six = [1, 2, 3, 4, 5, 6].map((n) => piece(`s${n}`, new Date(2026, 10, n === 1 ? 15 : 15 + n)));
    six[5] = piece("s6", new Date(2026, 11, 14));
    expect(explanationText(explainPrediction(predicted("High"), six, TODAY))).toBe("From 6 pieces, 15 Nov–14 Dec · High confidence");
    const two = [piece("x", new Date(2026, 11, 3)), piece("y", new Date(2026, 11, 10))];
    expect(explanationText(explainPrediction(predicted("Low"), two, TODAY))).toBe("From 2 pieces, 3–10 Dec · rough guess");
    expect(explanationText(explainPrediction(predicted("High"), [], TODAY))).toBe(`No erg pieces in the last ${defaultEngineConfig.windowDays} days`);
    expect(explanationText(explainPrediction(predicted("High"), [piece("old", new Date(2026, 9, 15))], TODAY))).toBe("No erg pieces in the last 30 days");
  });

  test("aSinglePieceNamesOneDayAndMediumReadsMediumConfidence", () => {
    const text = explanationText(explainPrediction(predicted("Medium"), [piece("x", new Date(2026, 11, 3))], TODAY));
    expect(text).toBe("From 1 piece, 3 Dec · Medium confidence");
  });
});
