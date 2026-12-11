//
//  ViewerRankRules.swift
//  Rowing Pals
//

import Foundation

/// Where the viewer stands on a test board: the "You #4" on each tile of the wide Rankings screen.
/// The board and the tiles both order a test's results with `bestFirst`, so they cannot disagree.
enum ViewerRankRules {
    /// The viewer's place on a ranked board, or nil when they are not on it.
    static func viewerRank(rows: [(userId: UUID, rank: Int)], viewer: UUID) -> Int? {
        rows.first { $0.userId == viewer }?.rank
    }

    /// One row per rower, their best result (the fastest time, or for a timed test the furthest
    /// distance), best first. Equal results are ordered by rower id so the order never varies.
    static func bestFirst<Row>(
        _ rows: [Row],
        isDurationBased: Bool,
        userId: (Row) -> UUID,
        distanceM: (Row) -> Int,
        timeMs: (Row) -> Int
    ) -> [Row] {
        func isBetter(_ a: Row, than b: Row) -> Bool {
            isDurationBased ? distanceM(a) > distanceM(b) : timeMs(a) < timeMs(b)
        }
        var bestByUser: [UUID: Row] = [:]
        for row in rows {
            if let existing = bestByUser[userId(row)], !isBetter(row, than: existing) { continue }
            bestByUser[userId(row)] = row
        }
        return bestByUser.values.sorted { a, b in
            if isBetter(a, than: b) { return true }
            if isBetter(b, than: a) { return false }
            return userId(a).uuidString < userId(b).uuidString
        }
    }

    /// One test's board from every result posted to it, ranked from 1 as the leaderboard is.
    static func rankedBoard(
        results: [(userId: UUID, distanceM: Int, timeMs: Int)],
        isDurationBased: Bool
    ) -> [(userId: UUID, rank: Int)] {
        bestFirst(results, isDurationBased: isDurationBased,
                  userId: { $0.userId }, distanceM: { $0.distanceM }, timeMs: { $0.timeMs })
            .enumerated()
            .map { (userId: $0.element.userId, rank: $0.offset + 1) }
    }
}
