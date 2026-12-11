//
//  TurnRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Rowing in turns: a workout's pieces handed out to the rowers in rotation.
struct TurnRulesTests {
    private let a = UUID()
    private let me = UUID()
    private let c = UUID()

    private func pieces(_ count: Int) -> [TurnPiece] {
        (0..<count).map { TurnPiece(id: $0, distanceM: 500, timeMs: 100_000, rate: 24, segmentId: UUID(), repIndex: $0) }
    }

    private func intervalSegment(label: SegmentLabel, reps: Int) -> DraftSegment {
        var segment = DraftSegment(manualLabel: label)
        segment.isInterval = true
        segment.repRows = (1...reps).map {
            MonitorRow(timeMs: 100_000 + $0, distanceM: 500, splitMs: 100_000, rate: 24, number: $0)
        }
        // The piece's totals are its reps added up, so every rep is there.
        segment.distanceM = reps * 500
        segment.timeMs = (1...reps).reduce(0) { $0 + 100_000 + $1 }
        return segment
    }

    private func continuousSegment(label: SegmentLabel, distanceM: Int, timeMs: Int, rate: Double) -> DraftSegment {
        var segment = DraftSegment(manualLabel: label)
        segment.distanceM = distanceM
        segment.timeMs = timeMs
        segment.rate = rate
        return segment
    }

    @Test func testRotationGoesRoundInOrder() {
        #expect(TurnRules.rotation(pieceCount: 6, rowers: [a, me, c]) == [a, me, c, a, me, c])
    }

    @Test func testUnevenCountGivesFirstRowersOneMore() {
        let owners = TurnRules.rotation(pieceCount: 7, rowers: [a, me, c])
        let grouped = TurnRules.byRower(pieces(7), owners: owners)
        #expect(grouped[a]?.count == 3)
        #expect(grouped[me]?.count == 2)
        #expect(grouped[c]?.count == 2)
    }

    @Test func testMoreRowersThanPiecesLeavesSomeOut() {
        let owners = TurnRules.rotation(pieceCount: 2, rowers: [a, me, c])
        let grouped = TurnRules.byRower(pieces(2), owners: owners)
        #expect(grouped.keys.count == 2)
        #expect(grouped[c] == nil)
    }

    @Test func testNoRowersGivesNoOwners() {
        #expect(TurnRules.rotation(pieceCount: 4, rowers: []).isEmpty)
    }

    @Test func testPiecesSkipWarmupAndCooldown() {
        let segments = [
            continuousSegment(label: .warmup, distanceM: 2000, timeMs: 480_000, rate: 18),
            intervalSegment(label: .main, reps: 8),
            continuousSegment(label: .cooldown, distanceM: 2000, timeMs: 480_000, rate: 18),
        ]
        let result = TurnRules.pieces(in: segments)
        #expect(result.count == 8)
        #expect(result.map(\.id) == Array(0...7))
        #expect(result.map(\.repIndex) == Array(0...7))
        #expect(result.allSatisfy { $0.segmentId == segments[1].id })
    }

    @Test func testContinuousSegmentsAreOnePieceEach() {
        let segments = (0..<3).map { _ in
            continuousSegment(label: .extra, distanceM: 2000, timeMs: 480_000, rate: 24.4)
        }
        let result = TurnRules.pieces(in: segments)
        #expect(result.count == 3)
        #expect(result.allSatisfy { $0.repIndex == nil })
        #expect(result.map(\.id) == [0, 1, 2])
        #expect(result.allSatisfy { $0.rate == 24 && $0.distanceM == 2000 })
    }

    @Test func testIntervalSegmentWithNoRepsReadIsOnePiece() {
        var segment = DraftSegment(manualLabel: .main)
        segment.isInterval = true
        segment.distanceM = 4000
        segment.timeMs = 960_000
        segment.rate = 26.4
        let result = TurnRules.pieces(in: [segment])
        #expect(result.count == 1)
        #expect(result.first?.distanceM == 4000)
        #expect(result.first?.timeMs == 960_000)
        #expect(result.first?.rate == 26)
        #expect(result.first?.repIndex == nil)
    }

    /// A rep that didn't read means not every rep is there (user, 2026-12-11): the piece is rowed
    /// as one, never split into the reps that did read.
    @Test func aPieceWithAnUnreadableRepIsOnePiece() {
        let segment = Self.segmentWithUnreadableMiddleRep()
        let pieces = TurnRules.pieces(in: [segment])
        #expect(pieces.count == 1)
        #expect(pieces.first?.repIndex == nil)
    }

    static func segmentWithUnreadableMiddleRep() -> DraftSegment {
        var segment = DraftSegment(manualLabel: .main)
        segment.isInterval = true
        segment.repRows = [
            MonitorRow(timeMs: 100_000, distanceM: 500, splitMs: 100_000, rate: 28, number: 1),
            MonitorRow(timeMs: nil, distanceM: 500, splitMs: nil, rate: 30, number: 2),
            MonitorRow(timeMs: 102_000, distanceM: 500, splitMs: 102_000, rate: 32, number: 3),
        ]
        segment.distanceM = 1500
        segment.timeMs = 303_000
        return segment
    }

    /// No reps are made up and none are posted with one missing: only the summary goes up.
    @Test func aPieceWithAnUnreadableRepPostsNoReps() {
        let segment = Self.segmentWithUnreadableMiddleRep()
        #expect(segment.isInterval && !segment.repsAreComplete)
        #expect(segment.postedReps.isEmpty)
        #expect(segment.postedRepRates.isEmpty)
    }
}
