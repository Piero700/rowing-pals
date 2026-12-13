//
//  RowerGroup.swift
//  Rowing Pals
//

import Foundation

/// The four groups a coach plans by on Who's available (decision 123), from a rower's gender and
/// level, in the order they're shown; rowers with no gender go last, in Not set.
nonisolated enum RowerGroup: Int, CaseIterable, Identifiable, Hashable {
    case seniorMen, seniorWomen, noviceMen, noviceWomen, notSet

    var id: Int { rawValue }

    var label: String {
        switch self {
        case .seniorMen: "Senior men"
        case .seniorWomen: "Senior women"
        case .noviceMen: "Novice men"
        case .noviceWomen: "Novice women"
        case .notSet: "Not set"
        }
    }

    /// No gender is Not set; no category counts as novice, the column's default.
    static func of(gender: RowerGender?, category: RowerCategory?) -> RowerGroup {
        guard let gender else { return .notSet }
        switch (gender, category ?? .novice) {
        case (.male, .senior): return .seniorMen
        case (.female, .senior): return .seniorWomen
        case (.male, .novice): return .noviceMen
        case (.female, .novice): return .noviceWomen
        }
    }
}
