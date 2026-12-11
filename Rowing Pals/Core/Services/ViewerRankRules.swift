//
//  ViewerRankRules.swift
//  Rowing Pals
//

import Foundation

/// Where the viewer stands on a test board: the "You #4" on each tile of the wide Rankings screen.
enum ViewerRankRules {
    /// The viewer's place on a ranked board, or nil when they are not on it.
    static func viewerRank(rows: [(userId: UUID, rank: Int)], viewer: UUID) -> Int? {
        rows.first { $0.userId == viewer }?.rank
    }

    /// One test's board from every result posted to it: each rower's best (the fastest time, or
    /// for a timed test the furthest distance), best first, ranked from 1 as the leaderboard is.
    static func rankedBoard(
        results: [(userId: UUID, distanceM: Int, timeMs: Int)],
        isDurationBased: Bool
    ) -> [(userId: UUID, rank: Int)] {
        func isBetter(_ a: (userId: UUID, distanceM: Int, timeMs: Int),
                      than b: (userId: UUID, distanceM: Int, timeMs: Int)) -> Bool {
            isDurationBased ? a.distanceM > b.distanceM : a.timeMs < b.timeMs
        }
        var bestByUser: [UUID: (userId: UUID, distanceM: Int, timeMs: Int)] = [:]
        for result in results {
            if let existing = bestByUser[result.userId], !isBetter(result, than: existing) { continue }
            bestByUser[result.userId] = result
        }
        return bestByUser.values
            .sorted { isBetter($0, than: $1) }
            .enumerated()
            .map { (userId: $0.element.userId, rank: $0.offset + 1) }
    }
}
