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
}
