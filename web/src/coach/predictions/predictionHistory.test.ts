import { predict } from "../../paceEngine";
import { athleteFrom, day, historyFrom, isShowable, type SessionRow } from "./predictionHistory";
import { computePredictions } from "./computePredictions";
import type { RosterData } from "./rosterData";

const seg = (label: string, position: number, distance_m: number, time_ms: number, extra: object = {}) => ({
  id: null, label, position, distance_m, time_ms, split_ms: null, rate: null, rep_distance_m: null, ...extra,
});

// PaceInputsTests.onlyMainSegmentsOfZonedSessionsFeedTheEngine
const rows: SessionRow[] = [
  { id: "3F2504E0-4F89-11D3-9A0C-0305E82C3301", session_date: "2026-10-01", zone: "AN", rpe: 9, segments: [
    seg("warmup", 0, 2000, 540000, { split_ms: 135000, rate: 20 }),
    seg("main", 1, 2000, 420000, { split_ms: 105000, rate: 32 }),
    seg("cooldown", 2, 2000, 600000, { split_ms: 150000, rate: 18 }),
  ] },
  { id: "3F2504E0-4F89-11D3-9A0C-0305E82C3302", session_date: "2026-10-02", zone: null, rpe: null, segments: [
    seg("main", 0, 10000, 2700000, { split_ms: 135000, rate: 18 }),
  ] },
  { id: "3F2504E0-4F89-11D3-9A0C-0305E82C3303", session_date: "2026-10-03", zone: "TR", rpe: null, segments: [
    seg("main", 2, 1000, 212000),
    seg("main", 0, 4000, 860000, { rep_distance_m: 500 }),
  ] },
];

test("onlyMainSegmentsOfZonedSessionsFeedTheEngine", () => {
  const history = historyFrom(rows, []);
  const pace = history.filter((s) => !s.volumeOnly);
  const volume = history.filter((s) => s.volumeOnly);

  expect(pace).toHaveLength(3);
  expect(pace[0].id).toBe("3F2504E0-4F89-11D3-9A0C-0305E82C3301");
  expect(pace[0].distanceM).toBe(2000);
  expect(pace[0].timeS).toBe(420);
  expect(pace[0].tag).toBe("AN");
  expect(pace[0].rpe).toBe(9);
  expect(pace[1].id).toBe("3F2504E0-4F89-11D3-9A0C-0305E82C3303");
  expect(pace[1].repDistanceM).toBe(500);
  expect(pace[2].id).toBe("3F2504E0-4F89-11D3-9A0C-0305E82C3303-2");

  expect(volume.map((s) => s.id)).toEqual([
    "3F2504E0-4F89-11D3-9A0C-0305E82C3301-v0",
    "3F2504E0-4F89-11D3-9A0C-0305E82C3301-v2",
    "3F2504E0-4F89-11D3-9A0C-0305E82C3302-v0",
  ]);
  expect(volume.every((s) => s.tag === "UT2" && s.splitS === null && s.rpe === null)).toBe(true);
  expect(volume.map((s) => s.timeS)).toEqual([540, 600, 2700]);

  const asOf = new Date(2026, 9, 4);
  const prediction = predict(history, 2000, asOf);
  expect(prediction.anchor?.sessionIds).toEqual(["3F2504E0-4F89-11D3-9A0C-0305E82C3301"]);
  expect(isShowable(prediction)).toBe(true);
  const paceOnly = predict(pace, 2000, asOf);
  expect(prediction.load.trimpLite).toBeGreaterThan(paceOnly.load.trimpLite);
  expect(prediction.load.sessionCount).toBe(paceOnly.load.sessionCount);
});

test("aPopulationEstimateIsNotShownYet", () => {
  const prediction = predict([], 2000, new Date(), undefined, { age: 27, sex: "male", weightKg: 82 });
  expect(prediction.confidenceScore).toBe("Population Estimate");
  expect(isShowable(prediction)).toBe(false);
});

test("populationEstimateNotShowable", () => {
  const data: RosterData = {
    profiles: [{ id: "r1", gender: "M" } as RosterData["profiles"][number]],
    squads: [], totals: [], sessions: [], twoKs: [],
    privateDetails: { r1: { birth_date: "1999-05-01", weight_kg: 82 } }, declaredBests: [],
  };
  const out = computePredictions(data, [new Date(2026, 9, 4)]);
  expect(out.get("r1")?.get("2026-10-04")).toBeNull();
});

test("historyMatchesSwift: a test piece is one continuous effort", () => {
  const history = historyFrom([
    { id: "s1", session_date: "2026-10-01", zone: "AN", rpe: null, test_results: [{ segment_id: "seg-a" }],
      segments: [seg("main", 0, 5000, 1200000, { id: "seg-a", split_ms: 120000, rate: 28 })] },
  ], []);
  expect(history[0].repDistanceM).toBe(5000);
  expect(history[0].splitS).toBe(120);
  expect(history[0].strokeRate).toBe(28);
});

test("historyMatchesSwift: declared bests are all-out declared pieces on the day entered", () => {
  const history = historyFrom([], [{ id: "b1", distance_m: 2000, time_ms: 420000, set_on: "2026-09-30" }]);
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ id: "best-b1", tag: "AN", distanceM: 2000, timeS: 420, repDistanceM: 2000, declared: true });
  expect(history[0].date).toEqual(new Date(2026, 8, 30));
});

test("historyMatchesSwift: a bad date drops the row instead of passing NaN", () => {
  const bad: SessionRow = { ...rows[0], session_date: "2026-13-45" };
  expect(historyFrom([bad, { ...rows[0], session_date: "nonsense" }], [{ id: "b", distance_m: 2000, time_ms: 1, set_on: "x" }])).toEqual([]);
  expect(day("2026-10-01")?.getDate()).toBe(1);
  expect(day("2026-02-30")).toBeNull();
});

test("athleteFromGenderAgeAndWeight", () => {
  const asOf = new Date(2026, 9, 4);
  expect(athleteFrom(null, undefined, asOf)).toBeNull();
  expect(athleteFrom("F", undefined, asOf)).toEqual({ age: null, sex: "female", weightKg: null });
  expect(athleteFrom("M", { birth_date: "2000-10-05", weight_kg: 80 }, asOf)).toEqual({ age: 25, sex: "male", weightKg: 80 });
  expect(athleteFrom(null, { birth_date: "2000-10-04", weight_kg: null }, asOf)?.age).toBe(26);
});

test("asOfEarlierUsesOnlyEarlierSessions", () => {
  const twoK = (id: string, date: string, ms: number): SessionRow => ({
    id, session_date: date, zone: "AN", rpe: 9, segments: [seg("main", 0, 2000, ms, { split_ms: ms / 4, rate: 32 })],
  });
  const data: RosterData = {
    profiles: [{ id: "r1", gender: null } as RosterData["profiles"][number]],
    squads: [], totals: [], twoKs: [], privateDetails: {}, declaredBests: [],
    sessions: [{ ...twoK("early", "2026-10-01", 420000), user_id: "r1" }, { ...twoK("late", "2026-10-20", 400000), user_id: "r1" }],
  };
  const out = computePredictions(data, [new Date(2026, 9, 10), new Date(2026, 9, 21)]);
  expect(out.get("r1")?.get("2026-10-10")?.anchor?.sessionIds).toEqual(["early"]);
  expect(out.get("r1")?.get("2026-10-21")?.anchor?.sessionIds).toContain("late");
});
