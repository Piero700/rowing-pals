//
//  ScreenOrderTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
import UIKit
@testable import Rowing_Pals

/// Photos of one workout's screens put in order however they were added, and reps shown only when
/// every one is there (user, 2026-12-11).
struct ScreenOrderTests {
    private static func rep(_ seconds: Int, rate: Int = 28, number: Int? = nil) -> MonitorRow {
        MonitorRow(timeMs: seconds * 1000, distanceM: 500, splitMs: seconds * 1000, rate: rate, number: number)
    }

    private static let base = Date(timeIntervalSince1970: 1_800_000_000)

    // MARK: ScreenOrder

    @Test func numberedRowsGoByNumber() {
        let screens = [
            ScreenOrder.Screen(rows: [Self.rep(100, number: 5), Self.rep(101, number: 6)]),
            ScreenOrder.Screen(rows: [Self.rep(102, number: 1), Self.rep(103, number: 2)]),
        ]
        #expect(ScreenOrder.order(screens, isInterval: true) == [1, 0])
    }

    @Test func aContinuousPieceGoesByItsRunningMetres() {
        func split(_ metres: Int) -> MonitorRow { MonitorRow(timeMs: 110_000, distanceM: metres, splitMs: 110_000, rate: 22) }
        let screens = [
            ScreenOrder.Screen(rows: [split(3000), split(3500), split(4000)]),
            ScreenOrder.Screen(rows: [split(500), split(1000), split(1500)]),
            ScreenOrder.Screen(rows: [split(2000), split(2500)]),
        ]
        #expect(ScreenOrder.order(screens, isInterval: false) == [1, 2, 0])
    }

    @Test func aTimedPieceGoesByItsRunningTime() {
        func split(_ minutes: Int) -> MonitorRow { MonitorRow(timeMs: minutes * 60_000, distanceM: 1300, splitMs: 115_000, rate: 20) }
        let screens = [ScreenOrder.Screen(rows: [split(25), split(30)]), ScreenOrder.Screen(rows: [split(5), split(10)])]
        #expect(ScreenOrder.order(screens, isInterval: false) == [1, 0])
    }

    @Test func overlappingRowsDecideTheOrder() {
        let first = (100...105).map { Self.rep($0) }
        let last = (103...108).map { Self.rep($0) }
        #expect(ScreenOrder.order([.init(rows: last), .init(rows: first)], isInterval: true) == [1, 0])
    }

    @Test func overlapBeatsTheTimeTaken() {
        let first = (100...105).map { Self.rep($0) }
        let last = (103...108).map { Self.rep($0) }
        let screens = [ScreenOrder.Screen(rows: last, takenAt: Self.base), .init(rows: first, takenAt: Self.base + 60)]
        #expect(ScreenOrder.order(screens, isInterval: true) == [1, 0])
    }

    @Test func screensThatDontOverlapGoByWhenTheyWereTaken() {
        let screens = [
            ScreenOrder.Screen(rows: (110...113).map { Self.rep($0) }, takenAt: Self.base + 30),
            ScreenOrder.Screen(rows: (100...103).map { Self.rep($0) }, takenAt: Self.base),
        ]
        #expect(ScreenOrder.order(screens, isInterval: true) == [1, 0])
    }

    @Test func withNothingToGoOnTheyStayAsAdded() {
        let screens = [ScreenOrder.Screen(rows: (110...113).map { Self.rep($0) }), .init(rows: (100...103).map { Self.rep($0) })]
        #expect(ScreenOrder.order(screens, isInterval: true) == [0, 1])
    }

    // MARK: Every rep there, or no table

    @Test func repsAreCompleteWhenTheyAddUpToTheTotal() {
        let tens = (1...10).map { _ in DraftRep(distanceM: 500, timeMs: 100_000, rate: 28) }
        #expect(DraftSegment.repsAreComplete(tens, distanceM: 5000, timeMs: 1_000_000, expectedCount: 10))
        // Timed reps: the metres differ, the times add up (within 0.1 s a rep).
        let timed = [2610, 2598, 2603].map { DraftRep(distanceM: $0, timeMs: 720_000, rate: 22) }
        #expect(DraftSegment.repsAreComplete(timed, distanceM: 9426, timeMs: 2_160_100, expectedCount: nil))
    }

    @Test func repsMissingFromThePhotosAreNotComplete() {
        // 7 of a 10 × 1000m (the real IMG_0866): 7000 of 10000 m.
        let seven = (1...7).map { _ in DraftRep(distanceM: 1000, timeMs: 223_000, rate: 26) }
        #expect(!DraftSegment.repsAreComplete(seven, distanceM: 10_000, timeMs: 2_234_600, expectedCount: 10))
        // The first 4 of a 20 × 1:00, title unread.
        let four = (1...4).map { _ in DraftRep(distanceM: 290, timeMs: 60_000, rate: 30) }
        #expect(!DraftSegment.repsAreComplete(four, distanceM: 5800, timeMs: 1_200_000, expectedCount: nil))
        #expect(!DraftSegment.repsAreComplete([], distanceM: 5000, timeMs: 1_000_000, expectedCount: nil))
    }

    @Test func aPieceMissingRepsPostsNoneOfThem() {
        var fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: 2_234_600, confidence: 1), distanceM: MonitorField(value: 10_000, confidence: 1),
            splitMs: MonitorField(value: 111_700, confidence: 1), rate: MonitorField(value: 26, confidence: 1),
            repDistanceM: 1000, isIntervalWorkout: true)
        fields.repRows = (1...7).map { _ in MonitorRow(timeMs: 223_000, distanceM: 1000, splitMs: 111_500, rate: 26) }
        let segment = DraftSegment(label: .main, photoJPEG: Data([0]), fields: fields)
        #expect(segment.isMissingReps)
        #expect(segment.postedReps.isEmpty)
        #expect(segment.postedRepRates.isEmpty)
    }

    @Test func splitRowsArePostedOnlyWhenTheyCoverThePiece() {
        func split(_ metres: Int) -> MonitorRow { MonitorRow(timeMs: 110_000, distanceM: metres, splitMs: 110_000, rate: 22) }
        #expect(DraftSegment.splitRowsAreComplete([split(500), split(1000), split(1500), split(2000)], distanceM: 2000, timeMs: 440_000))
        #expect(!DraftSegment.splitRowsAreComplete([split(500), split(1000)], distanceM: 2000, timeMs: 440_000))
    }

    // MARK: Correcting a rep

    @Test func correctingARepMovesTheTotalsAndMarksItEdited() {
        var fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: 400_000, confidence: 1), distanceM: MonitorField(value: 2000, confidence: 1),
            splitMs: MonitorField(value: 100_000, confidence: 1), rate: MonitorField(value: 28, confidence: 1),
            repDistanceM: 500, isIntervalWorkout: true)
        fields.repRows = (1...4).map { _ in MonitorRow(timeMs: 100_000, distanceM: 500, splitMs: 100_000, rate: 28) }
        var segment = DraftSegment(label: .main, photoJPEG: Data([0]), fields: fields)
        #expect(!segment.numbersEdited)
        segment.setRep(1, to: DraftRep(distanceM: 500, timeMs: 98_000, rate: 32))
        #expect(segment.timeMs == 398_000)
        #expect(segment.rate == 29)
        #expect(segment.repsAreComplete)
        #expect(segment.postedReps.map(\.timeMs) == [100_000, 98_000, 100_000, 100_000])
        #expect(segment.numbersEdited)
    }

    // MARK: The real 20 × 500m, picked in the wrong order

    private static func intervals(in file: String) async throws -> [MonitorRow] {
        let url = OCRRegressionFixture.samplesURL.appendingPathComponent(file)
        let image = try #require(UIImage(contentsOfFile: url.path))
        return MonitorParser.intervalRows(try await OCRService.recognizeText(in: image)).filter { !$0.isSummary }
    }

    /// Picked last screen first: reps 14–20, then 1–8, then 9–16. With the times the photos were taken
    /// the three still join into the 20 reps in order.
    @Test func theThreeScreensOfThe20x500mJoinInOrderWhicheverWayTheyWerePicked() async throws {
        let first = try await Self.intervals(in: "IMG_0897.jpeg")
        let middle = try await Self.intervals(in: "IMG_0898.jpeg")
        let last = try await Self.intervals(in: "IMG_0899.jpeg")
        let inOrder = NotepadRules.stitch([first, middle, last])
        try #require(inOrder.count == 20)

        let picked = [
            ScreenOrder.Screen(rows: last, takenAt: Self.base + 40),
            ScreenOrder.Screen(rows: first, takenAt: Self.base),
            ScreenOrder.Screen(rows: middle, takenAt: Self.base + 20),
        ]
        let order = ScreenOrder.order(picked, isInterval: true)
        #expect(order == [1, 2, 0])
        #expect(NotepadRules.stitch(order.map { picked[$0].rows }) == inOrder)
    }

    /// The last screen repeats the end of the one before, so those two find their order with no
    /// times at all.
    @Test func theOverlappingScreensOfThe20x500mOrderThemselves() async throws {
        let middle = try await Self.intervals(in: "IMG_0898.jpeg")
        let last = try await Self.intervals(in: "IMG_0899.jpeg")
        #expect(ScreenOrder.order([.init(rows: last), .init(rows: middle)], isInterval: true) == [1, 0])
    }
}
