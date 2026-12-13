// The acceptance test for the port, as GoldenVectorTests.swift: every case and every parsing check in
// PaceEngine/golden_vectors.json must reproduce the Python reference.

import vectors from "../../../PaceEngine/golden_vectors.json";
import {
  agePerformanceFactor,
  componentEntries,
  formatSeconds,
  isTierName,
  makeEngineConfig,
  makeSessionInput,
  normaliseRPE,
  predict,
  schemaVersion,
  weightAdjustmentFactor,
  zoneTargetSplit,
  type AthleteProfile,
  type EngineConfig,
  type SessionInput,
} from "./index";

interface GoldenRow {
  id: string;
  date: string;
  distance_m: number;
  time_s?: number | null;
  split_s?: number | null;
  stroke_rate?: number | null;
  tag: string;
  rep_distance_m?: number | null;
  rpe?: number | null;
  bodyweight_kg?: number | null;
  declared?: boolean | null;
  volume_only?: boolean | null;
}

interface GoldenExpected {
  predicted_split_seconds: number | null;
  predicted_total_time_seconds: number | null;
  predicted_split_formatted: string | null;
  predicted_total_time_formatted: string | null;
  predicted_split_range_seconds: number | null;
  predicted_total_time_range_seconds: number | null;
  confidence_score: string;
  confidence_numeric: number;
  anchor_tier: string | null;
  anchor_method: string | null;
  anchor_session_ids: string[] | null;
  components: Record<string, number>;
  load_trimp_lite: number;
  load_modifier_seconds: number;
  load_after_measurement_share: number;
  load_session_count: number;
  personal_paul_seconds: number | null;
  personal_paul_fitted: boolean | null;
  steady_change_seconds: number | null;
  spread_seconds: number;
  two_k_equivalent_by_tier: Record<string, number>;
  weight_adjusted_total_seconds: number | null;
  age_graded_total_seconds: number | null;
  flags: string[];
}

interface GoldenCase {
  name: string;
  as_of: string;
  target_distance_m: number;
  config_overrides: Record<string, number | boolean | string>;
  athlete: { age?: number | null; sex?: string | null; weight_kg?: number | null } | null;
  history: GoldenRow[];
  expected: GoldenExpected;
}

const file = vectors as unknown as {
  schema_version: string;
  tolerance: { seconds: number };
  cases: GoldenCase[];
  parsing: {
    format_seconds: { in: number; out: string | null }[];
    weight_adjustment_factor: { weight_kg: number; out: number }[];
    age_performance_factor: { age: number; out: number }[];
    normalise_rpe: { in: number; out: number | null }[];
    zone_target_split: { s2k: number; tag: string; distance_m: number; out: number }[];
  };
};
const tolerance = file.tolerance.seconds;

/** "YYYY-MM-DD" as that day on the local calendar (TZ=Europe/London in `npm test`). */
function day(text: string): Date {
  const [year, month, date] = text.split("-").map(Number);
  return new Date(year, month - 1, date);
}

/** `config_overrides` uses the Python snake_case names; each is mapped explicitly, as GoldenSupport.config does. */
function config(overrides: GoldenCase["config_overrides"]): { config: EngineConfig; unmapped: string[] } {
  const result = makeEngineConfig();
  const unmapped: string[] = [];
  const flags: Record<string, "steadyTrend" | "volumeAfterMeasurement" | "personalPaul" | "heldSplitFloor"> = {
    held_split_floor: "heldSplitFloor",
    steady_trend: "steadyTrend",
    volume_after_measurement: "volumeAfterMeasurement",
    personal_paul: "personalPaul",
  };
  const numbers: Record<string, keyof EngineConfig> = {
    rpe_sensitivity: "rpeSensitivity",
    rpe_max_correction: "rpeMaxCorrection",
    rpe_contradiction_points: "rpeContradictionPoints",
    weight_trend_sensitivity: "weightTrendSensitivity",
    weight_trend_min_kg: "weightTrendMinKg",
    window_days: "windowDays",
    paul_constant: "paulConstant",
    tier_spread_tolerance_s: "tierSpreadToleranceS",
    split_mismatch_tolerance: "splitMismatchTolerance",
    rate_sensitivity_s: "rateSensitivityS",
    personal_paul_prior_strength: "personalPaulPriorStrength",
  };
  for (const [key, value] of Object.entries(overrides)) {
    if (key === "maximal_anchor_method" && (value === "blend" || value === "closest_distance")) {
      result.maximalAnchorMethod = value;
    } else if (key === "submaximal_anchor_method" && (value === "blend" || value === "median" || value === "single_session")) {
      result.submaximalAnchorMethod = value;
    } else if (key === "volume_curve" && (value === "per_doubling" || value === "knots")) {
      result.volumeCurve = value;
    } else if (key in flags && typeof value === "boolean") {
      result[flags[key]] = value;
    } else if (key in numbers && typeof value === "number") {
      (result as unknown as Record<string, number>)[numbers[key]] = key === "window_days" ? Math.trunc(value) : value;
    } else {
      unmapped.push(key);
    }
  }
  return { config: result, unmapped };
}

function sessions(rows: GoldenRow[]): SessionInput[] {
  return rows.map((row) => {
    if (!isTierName(row.tag)) throw new Error(`unknown tag ${row.tag}`);
    return makeSessionInput({
      id: row.id,
      date: day(row.date),
      distanceM: row.distance_m,
      tag: row.tag,
      timeS: row.time_s ?? null,
      splitS: row.split_s ?? null,
      strokeRate: row.stroke_rate ?? null,
      repDistanceM: row.rep_distance_m ?? null,
      rpe: row.rpe ?? null,
      bodyweightKg: row.bodyweight_kg ?? null,
      declared: row.declared ?? false,
      volumeOnly: row.volume_only ?? false,
    });
  });
}

/** Numbers compare within the file's tolerance (0.02 s): Python rounds half-to-even, so exact equality is never the
 *  test. Null must meet null. */
function expectClose(
  actual: number | null | undefined,
  expected: number | null | undefined,
  label: string,
  within = tolerance,
): void {
  const got = actual ?? null;
  const want = expected ?? null;
  if (got === null || want === null) {
    expect(got, label).toBe(want);
    return;
  }
  expect(Math.abs(got - want), `${label}: got ${got}, expected ${want}`).toBeLessThanOrEqual(within);
}

describe("Golden vectors", () => {
  it("The vectors and the port share a schema version", () => {
    expect(file.schema_version).toBe(schemaVersion);
    expect(file.cases).toHaveLength(66);
    const parsing = file.parsing;
    expect(
      parsing.format_seconds.length +
        parsing.weight_adjustment_factor.length +
        parsing.age_performance_factor.length +
        parsing.normalise_rpe.length,
    ).toBe(34);
    expect(parsing.zone_target_split).toHaveLength(7);
  });

  describe("Prediction case", () => {
    it.each(file.cases.map((golden) => [golden.name, golden] as const))("%s", (_name, golden) => {
      const { config: engineConfig, unmapped } = config(golden.config_overrides);
      expect(unmapped, "Unmapped config overrides").toEqual([]);

      const athlete: AthleteProfile | null = golden.athlete
        ? { age: golden.athlete.age ?? null, sex: golden.athlete.sex ?? null, weightKg: golden.athlete.weight_kg ?? null }
        : null;
      const prediction = predict(
        sessions(golden.history),
        golden.target_distance_m,
        day(golden.as_of),
        engineConfig,
        athlete,
      );
      const expected = golden.expected;

      // Numbers, within tolerance.
      expectClose(prediction.predictedSplitSeconds, expected.predicted_split_seconds, "predicted_split_seconds");
      expectClose(
        prediction.predictedTotalTimeSeconds,
        expected.predicted_total_time_seconds,
        "predicted_total_time_seconds",
      );
      expectClose(
        prediction.predictedSplitRangeSeconds,
        expected.predicted_split_range_seconds,
        "predicted_split_range_seconds",
      );
      expectClose(
        prediction.predictedTotalTimeRangeSeconds,
        expected.predicted_total_time_range_seconds,
        "predicted_total_time_range_seconds",
      );
      expectClose(prediction.load.trimpLite, expected.load_trimp_lite, "load.trimp_lite");
      expectClose(prediction.load.modifierSeconds, expected.load_modifier_seconds, "load.modifier_seconds");
      expectClose(
        prediction.load.afterMeasurementShare,
        expected.load_after_measurement_share,
        "load.after_measurement_share",
      );
      expect(prediction.load.sessionCount, "load.session_count").toBe(expected.load_session_count);
      expectClose(
        prediction.personalPaul?.secondsPerDoubling,
        expected.personal_paul_seconds,
        "personal_paul.seconds_per_doubling",
      );
      expect(prediction.personalPaul?.fitted ?? null, "personal_paul.fitted").toBe(
        expected.personal_paul_fitted ?? null,
      );
      expectClose(prediction.steady?.changeSeconds, expected.steady_change_seconds, "steady.change_seconds");
      expectClose(prediction.diagnostics.spreadSeconds, expected.spread_seconds, "diagnostics.spread_seconds");
      expectClose(
        prediction.interpretation?.weightAdjusted?.totalTimeSeconds,
        expected.weight_adjusted_total_seconds,
        "weight_adjusted.total_time_seconds",
      );
      expectClose(
        prediction.interpretation?.ageGraded?.totalTimeSeconds,
        expected.age_graded_total_seconds,
        "age_graded.total_time_seconds",
      );

      // Exact.
      expect(prediction.predictedSplitFormatted, "predicted_split_formatted").toBe(
        expected.predicted_split_formatted ?? null,
      );
      expect(prediction.predictedTotalTimeFormatted, "predicted_total_time_formatted").toBe(
        expected.predicted_total_time_formatted ?? null,
      );
      expect(prediction.confidenceScore, "confidence_score").toBe(expected.confidence_score);
      expect(prediction.confidenceNumeric, "confidence_numeric").toBe(expected.confidence_numeric);
      expect(prediction.anchor?.tier ?? null, "anchor_tier").toBe(expected.anchor_tier ?? null);
      expect(prediction.anchor?.method ?? null, "anchor_method").toBe(expected.anchor_method ?? null);
      expect(prediction.anchor?.sessionIds ?? null, "anchor_session_ids").toEqual(expected.anchor_session_ids ?? null);

      // Flags as a set.
      expect(new Set(prediction.flags), "flags").toEqual(new Set(expected.flags));

      // Components, key by key.
      const components = new Map(componentEntries(prediction.components).map((entry) => [entry.key, entry.value]));
      expect(new Set(components.keys()), "component keys").toEqual(new Set(Object.keys(expected.components)));
      for (const [key, value] of Object.entries(expected.components)) {
        expectClose(components.get(key), value, `components.${key}`);
      }

      // Two-k equivalent by tier, key by key.
      const byTier = prediction.diagnostics.twoKEquivalentByTier;
      expect(new Set(Object.keys(byTier)), "two_k_equivalent_by_tier keys").toEqual(
        new Set(Object.keys(expected.two_k_equivalent_by_tier)),
      );
      for (const [key, value] of Object.entries(expected.two_k_equivalent_by_tier)) {
        expectClose(byTier[key], value, `two_k_equivalent_by_tier.${key}`);
      }
    });
  });

  it("format_seconds", () => {
    for (const check of file.parsing.format_seconds) {
      expect(formatSeconds(check.in), `format_seconds(${check.in})`).toBe(check.out);
    }
  });

  it("weight_adjustment_factor", () => {
    // The vectors round these to 10 dp.
    for (const check of file.parsing.weight_adjustment_factor) {
      expectClose(weightAdjustmentFactor(check.weight_kg), check.out, `weight_adjustment_factor(${check.weight_kg})`, 1e-9);
    }
  });

  it("age_performance_factor", () => {
    for (const check of file.parsing.age_performance_factor) {
      expectClose(agePerformanceFactor(check.age), check.out, `age_performance_factor(${check.age})`, 1e-9);
    }
  });

  it("zone_target_split", () => {
    for (const check of file.parsing.zone_target_split) {
      if (!isTierName(check.tag)) throw new Error(`unknown tag ${check.tag}`);
      expectClose(
        zoneTargetSplit(check.s2k, check.tag, check.distance_m),
        check.out,
        `zone_target_split(${check.s2k}, ${check.tag}, ${check.distance_m})`,
        1e-9,
      );
    }
  });

  it("normalise_rpe", () => {
    for (const check of file.parsing.normalise_rpe) {
      expectClose(normaliseRPE(check.in), check.out, `normalise_rpe(${check.in})`, 1e-9);
    }
  });
});
