//
//  PlanRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Weights and mixed sessions' plans (decision 115): how each item reads, what a practice
/// with a plan says about itself, and that the plan survives the database round trip.
struct PlanRulesTests {
    private static func exercise(_ name: String = "Back squat", sets: Int, reps: Int,
                                 unit: PlanExercise.Unit = .reps, load: ExerciseLoad? = nil) -> PlanItem {
        .exercise(PlanExercise(name: name, sets: sets, reps: reps, unit: unit, load: load, note: nil))
    }

    private static func practice(kind: PracticeKind, plan: [PlanItem], rounds: Int = 1) -> Practice {
        Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: Date(), endsAt: Date().addingTimeInterval(3600),
                 title: kind.defaultTitle, place: nil, kind: kind, plan: plan, rounds: rounds)
    }

    // MARK: - Each item's detail

    @Test func anExerciseAtAPercentOfMax() {
        #expect(PlanRules.detail(Self.exercise(sets: 4, reps: 6, load: ExerciseLoad(kind: .percent, value: 70))) == "4 × 6 · 70%")
    }

    @Test func anExerciseInKilograms() {
        #expect(PlanRules.detail(Self.exercise(sets: 3, reps: 8, load: ExerciseLoad(kind: .kg, value: 40))) == "3 × 8 · 40 kg")
        #expect(PlanRules.detail(Self.exercise(sets: 3, reps: 8, load: ExerciseLoad(kind: .kg, value: 42.5))) == "3 × 8 · 42.5 kg")
    }

    @Test func aHeldExerciseAtBodyweight() {
        let plank = Self.exercise("Plank", sets: 3, reps: 45, unit: .seconds, load: ExerciseLoad(kind: .bodyweight, value: nil))
        #expect(PlanRules.detail(plank) == "3 × 45 s · Bodyweight")
    }

    @Test func anExerciseWithNoLoad() {
        #expect(PlanRules.detail(Self.exercise(sets: 3, reps: 10)) == "3 × 10")
    }

    @Test func ergPieces() {
        let timed = PlanItem.erg(PlanErgPiece(measure: .time, value: 1_200_000, rate: 20, note: nil))
        let distance = PlanItem.erg(PlanErgPiece(measure: .distance, value: 2000, rate: nil, note: nil))
        #expect(PlanRules.detail(timed) == "20:00 · rate 20")
        #expect(PlanRules.detail(distance) == "2,000m")
        #expect(PlanRules.title(timed) == "Erg")
        #expect(PlanRules.title(Self.exercise(sets: 1, reps: 1)) == "Back squat")
    }

    // MARK: - The practice as a whole

    @Test func summaries() {
        let five = Array(repeating: Self.exercise(sets: 3, reps: 8), count: 5)
        #expect(PlanRules.summary(Self.practice(kind: .weights, plan: five)) == "5 exercises")
        #expect(PlanRules.summary(Self.practice(kind: .weights, plan: [Self.exercise(sets: 3, reps: 8)])) == "1 exercise")
        #expect(PlanRules.summary(Self.practice(kind: .mixed, plan: five, rounds: 3)) == "3 rounds")
        #expect(PlanRules.summary(Self.practice(kind: .mixed, plan: five, rounds: 1)) == "1 round")
        #expect(PlanRules.summary(Self.practice(kind: .practice, plan: [])) == nil)
    }

    @Test func headings() {
        let plan = [Self.exercise(sets: 3, reps: 8)]
        #expect(PlanRules.heading(Self.practice(kind: .mixed, plan: plan, rounds: 3)) == "3 rounds of")
        #expect(PlanRules.heading(Self.practice(kind: .mixed, plan: plan, rounds: 1)) == "Plan")
        #expect(PlanRules.heading(Self.practice(kind: .weights, plan: plan)) == "Plan")
    }

    // MARK: - Stored as JSON

    @Test func aPlanSurvivesTheRoundTrip() throws {
        let plan: [PlanItem] = [
            Self.exercise(sets: 4, reps: 6, load: ExerciseLoad(kind: .percent, value: 70)),
            .erg(PlanErgPiece(measure: .time, value: 1_200_000, rate: 20, note: "Steady")),
            Self.exercise("Plank", sets: 3, reps: 45, unit: .seconds, load: nil),
        ]
        let data = try JSONEncoder().encode(plan)
        let text = String(decoding: data, as: UTF8.self)
        #expect(text.contains("\"type\":\"exercise\""))
        #expect(text.contains("\"type\":\"erg\""))
        #expect(text.contains("\"unit\":\"seconds\""))
        #expect(try JSONDecoder().decode([PlanItem].self, from: data) == plan)
    }

    /// Review focus 1: before the migration has run, a practice has none of the new columns.
    @Test func aPracticeFromBeforeTheMigrationIsAnOrdinaryOne() throws {
        let json = """
        {"id":"\(UUID())","club_id":"\(UUID())","starts_at":"2026-12-03T18:00:00Z","ends_at":"2026-12-03T19:30:00Z"}
        """
        let practice = try Self.decoder.decode(Practice.self, from: Data(json.utf8))
        #expect(practice.kind == .practice)
        #expect(practice.plan.isEmpty)
        #expect(practice.rounds == 1)
    }

    /// Review focus 5: an item a newer app knows and this one doesn't is skipped, not fatal.
    @Test func anUnknownPlanItemIsSkipped() throws {
        let json = """
        {"id":"\(UUID())","club_id":"\(UUID())","starts_at":"2026-12-03T18:00:00Z","ends_at":"2026-12-03T19:30:00Z",
         "kind":"weights","rounds":1,
         "plan":[{"type":"swim","value":400},{"type":"exercise","name":"Deadlift","sets":3,"reps":5,"unit":"reps"}]}
        """
        let practice = try Self.decoder.decode(Practice.self, from: Data(json.utf8))
        #expect(practice.kind == .weights)
        #expect(practice.plan.count == 1)
        #expect(PlanRules.title(try #require(practice.plan.first)) == "Deadlift")
    }

    private static var decoder: JSONDecoder {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }

    // MARK: - The editor

    @Test func aWeightsOrMixedSessionNeedsSomethingInItsPlan() {
        #expect(PracticeEditorViewModel.planProblem(kind: .weights, plan: []) == "Add at least one exercise.")
        #expect(PracticeEditorViewModel.planProblem(kind: .mixed, plan: []) == "Add at least one exercise or erg piece.")
        #expect(PracticeEditorViewModel.planProblem(kind: .practice, plan: []) == nil)
        #expect(PracticeEditorViewModel.planProblem(kind: .weights, plan: [Self.exercise(sets: 3, reps: 8)]) == nil)
    }

    @Test func weightsAndCircuitsHaveTheirOwnOptions() {
        #expect(!PracticeEditorViewModel.titles.contains("Weights"))
        #expect(!PracticeEditorViewModel.titles.contains("Circuits"))
    }
}
