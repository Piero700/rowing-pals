//
//  RowerDayChipModel.swift
//  Rowing Pals
//

import Foundation

/// One chip in a day of the open week (decision 115): the start time (none for a race), what it is,
/// and its mark — for a rower their Available, Can't, not answered yet, or Attended / Missed once the
/// register is taken; for a coach how many rowers said Available (2026-12-13).
nonisolated struct RowerDayChipModel: Hashable, Sendable {
    enum Kind: Hashable, Sendable {
        case session(RPIcon)
        case race
    }

    enum Mark: Hashable, Sendable {
        case available, cant, open, attended, missed, none
        /// The coach's month: how many said Available (or can race).
        case availableCount(Int)
    }

    let time: String?
    let kind: Kind
    let mark: Mark
}
