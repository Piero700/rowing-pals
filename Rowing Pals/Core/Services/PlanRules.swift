//
//  PlanRules.swift
//  Rowing Pals
//

import Foundation

/// How a weights or mixed session's plan reads (decision 115): each item's title and detail, and
/// what the practice says about itself in the calendars.
nonisolated enum PlanRules {
    /// "Back squat", or "Erg" for an erg piece.
    static func title(_ item: PlanItem) -> String {
        switch item {
        case .exercise(let exercise): exercise.name
        case .erg: "Erg"
        }
    }

    /// "4 × 6 · 70%", "3 × 45 s · Bodyweight", "20:00 · rate 20", "2,000m".
    static func detail(_ item: PlanItem) -> String {
        switch item {
        case .exercise(let exercise):
            let reps = exercise.unit == .seconds ? "\(exercise.reps) s" : "\(exercise.reps)"
            let amount = "\(exercise.sets) × \(reps)"
            guard let load = exercise.load.flatMap(loadText) else { return amount }
            return "\(amount) · \(load)"
        case .erg(let piece):
            let value = piece.measure == .distance
                ? "\(piece.value.formattedWithGrouping)m"
                : minutesAndSeconds(piece.value)
            guard let rate = piece.rate else { return value }
            return "\(value) · rate \(rate)"
        }
    }

    /// The coach's note on an item, if any.
    static func note(_ item: PlanItem) -> String? {
        switch item {
        case .exercise(let exercise): exercise.note
        case .erg(let piece): piece.note
        }
    }

    /// "70%", "40 kg", "42.5 kg", "Bodyweight"; nil for a load with no number where one is needed.
    static func loadText(_ load: ExerciseLoad) -> String? {
        switch load.kind {
        case .bodyweight: return "Bodyweight"
        case .kg: return load.value.map { "\(number($0)) kg" }
        case .percent: return load.value.map { "\(number($0))%" }
        }
    }

    /// The calendars' line under the title: "5 exercises", "3 rounds"; nil for an ordinary practice.
    static func summary(_ practice: Practice) -> String? {
        switch practice.kind {
        case .practice:
            return nil
        case .weights:
            let count = practice.plan.count
            return count == 1 ? "1 exercise" : "\(count) exercises"
        case .mixed:
            return practice.rounds == 1 ? "1 round" : "\(practice.rounds) rounds"
        }
    }

    /// The plan card's heading: "3 rounds of" for a mixed session done more than once, else "Plan".
    static func heading(_ practice: Practice) -> String {
        practice.kind == .mixed && practice.rounds > 1 ? "\(practice.rounds) rounds of" : "Plan"
    }

    /// "40", "42.5".
    private static func number(_ value: Double) -> String {
        value.rounded() == value ? "\(Int(value))" : String(format: "%.1f", value)
    }

    /// "20:00" — minutes as rowers say them, as set workouts show a time piece.
    private static func minutesAndSeconds(_ ms: Int) -> String {
        let seconds = ms / 1000
        return String(format: "%d:%02d", seconds / 60, seconds % 60)
    }
}
