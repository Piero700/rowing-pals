//
//  ViewerRankTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The wide Rankings screen's "You #N" on each test tile, and the board's Rate column.
struct ViewerRankTests {
    private let viewer = UUID()
    private let other = UUID()

    @Test func rankFound() {
        let rows = [(userId: other, rank: 1), (userId: viewer, rank: 2), (userId: UUID(), rank: 3)]
        #expect(ViewerRankRules.viewerRank(rows: rows, viewer: viewer) == 2)
    }

    @Test func notOnBoardIsNil() {
        let rows = [(userId: other, rank: 1), (userId: UUID(), rank: 2)]
        #expect(ViewerRankRules.viewerRank(rows: rows, viewer: viewer) == nil)
        #expect(ViewerRankRules.viewerRank(rows: [], viewer: viewer) == nil)
    }

    @Test func distanceBoardRanksFastestFirstAndKeepsEachRowersBest() {
        let results = [
            (userId: other, distanceM: 2000, timeMs: 400_000),
            (userId: viewer, distanceM: 2000, timeMs: 410_000),
            (userId: viewer, distanceM: 2000, timeMs: 395_000),
        ]
        let ranked = ViewerRankRules.rankedBoard(results: results, isDurationBased: false)
        #expect(ranked.map(\.userId) == [viewer, other])
        #expect(ranked.map(\.rank) == [1, 2])
    }

    @Test func durationBoardRanksFurthestFirst() {
        let results = [
            (userId: other, distanceM: 8000, timeMs: 1_800_000),
            (userId: viewer, distanceM: 8100, timeMs: 1_800_000),
        ]
        let ranked = ViewerRankRules.rankedBoard(results: results, isDurationBased: true)
        #expect(ViewerRankRules.viewerRank(rows: ranked, viewer: viewer) == 1)
    }

    @Test func rateShowsWholeNumbersAndOneDecimal() {
        #expect(TestLeaderboardViewModel.rateValue(rate: 24, isEntered: false) == "24")
        #expect(TestLeaderboardViewModel.rateValue(rate: 24.5, isEntered: false) == "24.5")
    }

    @Test func rateIsADashWhenMissingOrEntered() {
        #expect(TestLeaderboardViewModel.rateValue(rate: nil, isEntered: false) == "—")
        #expect(TestLeaderboardViewModel.rateValue(rate: 30, isEntered: true) == "—")
    }

    /// The tile and the board order the same rows with the same function, ties and an ENTERED result included.
    @Test func tileRankEqualsBoardRankWithTiesAndEnteredResults() {
        struct Result { let userId: UUID; let distanceM: Int; let timeMs: Int; let isEntered: Bool }
        let tied = UUID()
        let results = [
            Result(userId: other, distanceM: 2000, timeMs: 400_000, isEntered: false),
            Result(userId: tied, distanceM: 2000, timeMs: 410_000, isEntered: false),
            Result(userId: viewer, distanceM: 2000, timeMs: 410_000, isEntered: false),
            Result(userId: viewer, distanceM: 2000, timeMs: 405_000, isEntered: true),
            Result(userId: UUID(), distanceM: 2000, timeMs: 450_000, isEntered: false),
        ]
        // The board's order (what its rows are numbered from).
        let boardOrder = ViewerRankRules.bestFirst(results, isDurationBased: false,
                                                   userId: { $0.userId }, distanceM: { $0.distanceM }, timeMs: { $0.timeMs })
        let boardRank = boardOrder.firstIndex { $0.userId == viewer }.map { $0 + 1 }
        // The tile's rank.
        let board = ViewerRankRules.rankedBoard(
            results: results.map { (userId: $0.userId, distanceM: $0.distanceM, timeMs: $0.timeMs) }, isDurationBased: false)
        #expect(ViewerRankRules.viewerRank(rows: board, viewer: viewer) == boardRank)
        #expect(boardRank == 2)
        #expect(boardOrder.first { $0.userId == viewer }?.isEntered == true)
        // Ties keep one fixed order however the rows arrive.
        let reversed = ViewerRankRules.rankedBoard(
            results: results.reversed().map { (userId: $0.userId, distanceM: $0.distanceM, timeMs: $0.timeMs) }, isDurationBased: false)
        #expect(reversed.map(\.userId) == board.map(\.userId))
    }
}
