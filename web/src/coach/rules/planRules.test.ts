import { describe, expect, it } from "vitest";
import type { ExerciseLoad, PlanErgPiece, PlanExercise, PlanItem, PracticeKind } from "./calendarTypes";
import * as PlanRules from "./planRules";
import { at, practice as makePractice } from "./testFixtures";

// Weights and mixed sessions' plans (decision 116): how each item reads, what a practice with a plan
// says about itself, and that the plan survives the database round trip.
const exercise = (name = "Back squat", o: { sets: number; reps: number; unit?: "reps" | "seconds"; load?: ExerciseLoad | null }): PlanExercise =>
  ({ type: "exercise", name, sets: o.sets, reps: o.reps, unit: o.unit ?? "reps", load: o.load ?? null, note: null });
const squat = (sets: number, reps: number, load?: ExerciseLoad) => exercise("Back squat", { sets, reps, load });
const erg = (p: Partial<PlanErgPiece> & Pick<PlanErgPiece, "measure" | "value">): PlanErgPiece =>
  ({ type: "erg", rate: null, note: null, ...p });
const practice = (kind: PracticeKind, plan: PlanItem[], rounds = 1) =>
  makePractice(at(2026, 12, 3, 18), { kind, plan, rounds, title: null, place: null });

describe("plan rules", () => {
  // MARK: - Each item's detail
  it("anExerciseAtAPercentOfMax", () => {
    expect(PlanRules.detail(squat(4, 6, { kind: "percent", value: 70 }))).toBe("4 × 6 · 70%");
  });

  it("anExerciseInKilograms", () => {
    expect(PlanRules.detail(squat(3, 8, { kind: "kg", value: 40 }))).toBe("3 × 8 · 40 kg");
    expect(PlanRules.detail(squat(3, 8, { kind: "kg", value: 42.5 }))).toBe("3 × 8 · 42.5 kg");
  });

  it("aHeldExerciseAtBodyweight", () => {
    const plank = exercise("Plank", { sets: 3, reps: 45, unit: "seconds", load: { kind: "bodyweight", value: null } });
    expect(PlanRules.detail(plank)).toBe("3 × 45 s · Bodyweight");
  });

  it("anExerciseWithNoLoad", () => {
    expect(PlanRules.detail(squat(3, 10))).toBe("3 × 10");
  });

  it("ergPieces", () => {
    const timed = erg({ measure: "time", value: 1_200_000, rate: 20 });
    const distance = erg({ measure: "distance", value: 2000 });
    expect(PlanRules.detail(timed)).toBe("20:00 · rate 20");
    expect(PlanRules.detail(distance)).toBe("2,000 m");
    expect(PlanRules.title(timed)).toBe("Erg");
    expect(PlanRules.title(squat(1, 1))).toBe("Back squat");
  });

  // MARK: - The practice as a whole
  it("summaries", () => {
    const five = Array.from({ length: 5 }, () => squat(3, 8));
    expect(PlanRules.summary(practice("weights", five))).toBe("5 exercises");
    expect(PlanRules.summary(practice("weights", [squat(3, 8)]))).toBe("1 exercise");
    expect(PlanRules.summary(practice("mixed", five, 3))).toBe("3 rounds");
    expect(PlanRules.summary(practice("mixed", five, 1))).toBe("1 round");
    expect(PlanRules.summary(practice("practice", []))).toBeNull();
  });

  it("headings", () => {
    const plan = [squat(3, 8)];
    expect(PlanRules.heading(practice("mixed", plan, 3))).toBe("3 rounds of");
    expect(PlanRules.heading(practice("mixed", plan, 1))).toBe("Plan");
    expect(PlanRules.heading(practice("weights", plan))).toBe("Plan");
  });

  // MARK: - Stored as JSON
  it("aPlanSurvivesTheRoundTrip", () => {
    const plan: PlanItem[] = [
      squat(4, 6, { kind: "percent", value: 70 }),
      erg({ measure: "time", value: 1_200_000, rate: 20, note: "Steady" }),
      exercise("Plank", { sets: 3, reps: 45, unit: "seconds" }),
    ];
    const text = JSON.stringify(plan);
    expect(text).toContain('"type":"exercise"');
    expect(text).toContain('"type":"erg"');
    expect(text).toContain('"unit":"seconds"');
    expect(PlanRules.decodePlan(JSON.parse(text))).toEqual(plan);
  });

  // Review focus 1: before the migration has run, a practice has none of the new columns.
  it("aPracticeFromBeforeTheMigrationIsAnOrdinaryOne", () => {
    const row = { id: "x", club_id: "y", starts_at: "2026-12-03T18:00:00Z", ends_at: "2026-12-03T19:30:00Z" };
    const cols = PlanRules.planColumns(row);
    expect(cols.kind).toBe("practice");
    expect(cols.plan).toEqual([]);
    expect(cols.rounds).toBe(1);
  });

  // Review focus 5: an item a newer app knows and this one doesn't is skipped, not fatal.
  it("anUnknownPlanItemIsSkipped", () => {
    const row = {
      kind: "weights", rounds: 1,
      plan: [{ type: "swim", value: 400 }, { type: "exercise", name: "Deadlift", sets: 3, reps: 5, unit: "reps" }],
    };
    const cols = PlanRules.planColumns(row);
    expect(cols.kind).toBe("weights");
    expect(cols.plan).toHaveLength(1);
    expect(PlanRules.title(cols.plan[0])).toBe("Deadlift");
  });
});
