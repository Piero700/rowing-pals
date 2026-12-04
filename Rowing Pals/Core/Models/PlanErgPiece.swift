//
//  PlanErgPiece.swift
//  Rowing Pals
//

import Foundation

/// An erg piece inside a mixed session's plan (decision 116): "20:00 at rate 20" between the lifts of
/// a circuit. A time (milliseconds) or a distance (metres), with an optional rate.
nonisolated struct PlanErgPiece: Codable, Hashable, Sendable {
    enum Measure: String, Codable, CaseIterable, Sendable {
        case time
        case distance
    }

    var measure: Measure
    /// Milliseconds for a time, metres for a distance.
    var value: Int
    var rate: Int?
    var note: String?
}
