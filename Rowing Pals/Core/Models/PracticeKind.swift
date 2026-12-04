//
//  PracticeKind.swift
//  Rowing Pals
//

import Foundation

/// What a practice is (decision 116): an ordinary one, a weights session with an exercise plan, or a
/// mixed session (circuits) whose plan mixes erg pieces and exercises over a number of rounds.
/// Stored in `practices.kind`; a practice from before the column existed is `.practice`.
nonisolated enum PracticeKind: String, Codable, CaseIterable, Hashable, Sendable {
    case practice
    case weights
    case mixed

    /// The "What" a new one starts with.
    var defaultTitle: String {
        switch self {
        case .practice: "Practice"
        case .weights: "Weights"
        case .mixed: "Circuits"
        }
    }

    /// The editor's title for a new one.
    var newTitle: String {
        switch self {
        case .practice: "New practice"
        case .weights: "New weights session"
        case .mixed: "New mixed session"
        }
    }

    /// The editor's title for one being changed.
    var editTitle: String {
        switch self {
        case .practice: "Edit practice"
        case .weights: "Edit weights session"
        case .mixed: "Edit mixed session"
        }
    }

    /// Whether it carries a plan.
    var hasPlan: Bool { self != .practice }
}
