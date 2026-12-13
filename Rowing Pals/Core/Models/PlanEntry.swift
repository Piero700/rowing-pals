//
//  PlanEntry.swift
//  Rowing Pals
//

import Foundation

/// A plan item while a coach edits it (decision 116), with an id of its own so a list can move and
/// delete it. The id isn't stored.
nonisolated struct PlanEntry: Identifiable, Hashable, Sendable {
    let id: UUID
    var item: PlanItem

    init(id: UUID = UUID(), item: PlanItem) {
        self.id = id
        self.item = item
    }
}
