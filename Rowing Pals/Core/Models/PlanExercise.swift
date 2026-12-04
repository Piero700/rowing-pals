//
//  PlanExercise.swift
//  Rowing Pals
//

import Foundation

/// One exercise in a weights or mixed session's plan (decision 115): "Back squat, 4 × 6 at 70%".
/// Reps can be counted or held for seconds (a plank). Nothing about it is logged (decision 54).
nonisolated struct PlanExercise: Codable, Hashable, Sendable {
    enum Unit: String, Codable, CaseIterable, Sendable {
        case reps
        case seconds
    }

    var name: String
    var sets: Int
    /// Repetitions, or seconds when `unit` is `.seconds`.
    var reps: Int
    var unit: Unit
    var load: ExerciseLoad?
    var note: String?

    init(name: String, sets: Int, reps: Int, unit: Unit = .reps, load: ExerciseLoad? = nil, note: String? = nil) {
        self.name = name
        self.sets = sets
        self.reps = reps
        self.unit = unit
        self.load = load
        self.note = note
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = try c.decode(String.self, forKey: .name)
        sets = max(1, try c.decodeIfPresent(Int.self, forKey: .sets) ?? 1)
        reps = max(1, try c.decodeIfPresent(Int.self, forKey: .reps) ?? 1)
        unit = (try? c.decodeIfPresent(Unit.self, forKey: .unit)) ?? .reps
        load = try? c.decodeIfPresent(ExerciseLoad.self, forKey: .load)
        note = try c.decodeIfPresent(String.self, forKey: .note)
    }

    private enum CodingKeys: String, CodingKey {
        case name, sets, reps, unit, load, note
    }
}
