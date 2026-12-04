//
//  ExerciseLoad.swift
//  Rowing Pals
//

import Foundation

/// How heavy an exercise in a weights or mixed session is (decision 115): kilograms, a percentage of
/// the rower's max, or bodyweight. Stored in a plan item as `{"kind": "kg", "value": 40}`.
nonisolated struct ExerciseLoad: Codable, Hashable, Sendable {
    enum Kind: String, Codable, CaseIterable, Sendable {
        case kg
        case percent
        case bodyweight
    }

    var kind: Kind
    /// Kilograms or a percentage; nil for bodyweight.
    var value: Double?
}
