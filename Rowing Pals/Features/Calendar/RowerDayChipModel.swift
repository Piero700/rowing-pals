//
//  RowerDayChipModel.swift
//  Rowing Pals
//

import Foundation

/// One chip in a day of the rower's open week (decision 115): the start time (none for a race), what
/// it is, and the rower's mark — Available, Can't, not answered yet, or Attended / Missed once the
/// register is taken.
nonisolated struct RowerDayChipModel: Hashable, Sendable {
    enum Kind: Hashable, Sendable {
        case session(RPIcon)
        case race
    }

    enum Mark: Hashable, Sendable {
        case available, cant, open, attended, missed, none
    }

    let time: String?
    let kind: Kind
    let mark: Mark
}
