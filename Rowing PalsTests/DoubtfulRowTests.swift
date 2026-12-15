//
//  DoubtfulRowTests.swift
//  Rowing PalsTests
//

import CoreGraphics
import Foundation
import Testing
@testable import Rowing_Pals

/// Review points out the numbers read off a row that doesn't add up, even after the closer look
/// (user, 2026-12-15).
struct DoubtfulRowTests {
    private static func observation(_ text: String, x: CGFloat, y: CGFloat) -> RecognizedTextObservation {
        RecognizedTextObservation(text: text, boundingBox: CGRect(x: x, y: y - 0.01, width: 0.07, height: 0.02), confidence: 1)
    }

    private static func screen(_ rows: [[String]]) -> [RecognizedTextObservation] {
        [observation("meter", x: 0.39, y: 0.64)] + rows.enumerated().flatMap { index, row in
            zip(row, [0.25, 0.39, 0.47, 0.57]).map { observation($0, x: $1, y: 0.61 - 0.03 * CGFloat(index)) }
        }
    }

    private static func row(_ ms: Int, doubtful: Bool = false) -> MonitorRow {
        MonitorRow(timeMs: ms, distanceM: 500, splitMs: ms, rate: 28, doesntAddUp: doubtful)
    }

    private static func segment(totalDoubtful: Bool = false, repRows: [MonitorRow]) -> DraftSegment {
        var fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: repRows.compactMap(\.timeMs).reduce(0, +), confidence: 1),
            distanceM: MonitorField(value: 500 * repRows.count, confidence: 1),
            splitMs: MonitorField(value: 100_000, confidence: 1), rate: MonitorField(value: 28, confidence: 1),
            repDistanceM: 500, isIntervalWorkout: true)
        fields.totalDoesntAddUp = totalDoubtful
        fields.repRows = repRows
        return DraftSegment(label: .main, photoJPEG: Data([0]), fields: fields)
    }

    // MARK: Reading

    @Test func aRowThatDoesntAddUpIsMarked() {
        let rows = MonitorParser.intervalRows(Self.screen([
            ["3:30.2", "1000", "1:45.1", "29"], ["1:45.5", "500", "1:46.5", "29"], ["1:43.7", "500", "1:43.7", "30"],
        ]))
        #expect(rows.map(\.doesntAddUp) == [false, true, false])
    }

    @Test func aSplitChangedToMatchTheTimeIsStillMarked() {
        // The tenth is put right from the time, but the time may be the misread one.
        let rows = MonitorParser.intervalRows(Self.screen([
            ["3:32.2", "1000", "1:46.1", "29"], ["1:48.5", "500", "1:48.5", "29"], ["1:43.3", "500", "1:43.7", "30"],
        ]))
        #expect(rows.last?.splitMs == 103_300)
        #expect(rows.map(\.doesntAddUp) == [false, false, true])
    }

    @Test func runningTotalsAreNotMarked() {
        let metres = MonitorParser.intervalRows(Self.screen([
            ["3:39.3", "1000", "1:49.6", "23"], ["1:47.4", "500", "1:47.4", "23"], ["1:51.9", "1000", "1:51.9", "23"],
        ]))
        #expect(metres.allSatisfy { !$0.doesntAddUp })
        let times = MonitorParser.intervalRows(Self.screen([
            ["10:00.0", "2214", "2:15.5", "18"], ["5:00.0", "1092", "2:17.3", "18"], ["10:00.0", "1122", "2:13.6", "19"],
        ]))
        #expect(times.allSatisfy { !$0.doesntAddUp })
    }

    @Test func aRowUnderOneThatDidntAllReadIsNotMarked() {
        // IMG_0647: the total lost its colon, so it can't be judged; the 600 m row still runs on
        // from the 300 m one.
        let dimTotal = MonitorParser.intervalRows(Self.screen([
            ["5217", "1500", "1:47.2", "21"], ["1:07.5", "300", "1:52.5", "20"], ["1:05.5", "600", "1:49.1", "21"],
        ]))
        #expect(dimTotal.count == 3 && dimTotal.allSatisfy { !$0.doesntAddUp })
        // IMG_0880: the metres missing from the 20:00 row; the 25:00 row runs on from its time.
        let noMetres = MonitorParser.intervalRows(Self.screen([
            ["25:00.0", "5397", "2:18.9", "17"], ["15:00.0", "3305", "2:16.1", "17"],
            ["20:00.0", "–", "2:21.2", "17"], ["25:00.0", "1030", "2:25.6", "17"],
        ]))
        #expect(noMetres.last?.doesntAddUp == false)
    }

    @Test func aTotalThatDoesntAddUpIsMarked() {
        let wrong = Self.screen([["6:55.3", "2000", "1:43.9", "24"], ["3:26.8", "1000", "1:43.4", "24"]])
        #expect(MonitorParser.parse(wrong).totalDoesntAddUp)
        let right = Self.screen([["6:55.7", "2000", "1:43.9", "24"], ["3:26.8", "1000", "1:43.4", "24"]])
        #expect(!MonitorParser.parse(right).totalDoesntAddUp)
    }

    @Test func aSecondScreenThatReadsTheRowRightClearsIt() {
        // Seen again on the next photo, where it adds up: that reading is kept, with no mark.
        var misread = Self.row(103_700, doubtful: true)
        misread.timeMs = 102_700
        let first = [Self.row(98_000), Self.row(108_500), misread]
        let next = [Self.row(108_500), Self.row(103_700), Self.row(107_000)]
        let joined = NotepadRules.join(first, next).rows
        #expect(joined.map(\.timeMs) == [98_000, 108_500, 103_700, 107_000])
        #expect(joined.allSatisfy { !$0.doesntAddUp })
    }

    // MARK: On Review

    @Test func theRepIsPointedOutUntilItsCorrected() {
        var segment = Self.segment(repRows: [Self.row(100_000), Self.row(101_000, doubtful: true), Self.row(102_000)])
        #expect(segment.doubtfulReps == [1])
        #expect(segment.repsCaption == "Rep 2 doesn't add up. Check its time and metres against your photo.")
        segment.setRep(1, to: DraftRep(distanceM: 500, timeMs: 101_500, rate: 28))
        #expect(segment.doubtfulReps.isEmpty)
        #expect(segment.repsCaption == nil)
        // Typed back as it was read: marked again, and not an edit.
        segment.setRep(1, to: DraftRep(distanceM: 500, timeMs: 101_000, rate: 28))
        #expect(segment.doubtfulReps == [1])
        #expect(!segment.numbersEdited)
    }

    @Test func correctingAnotherRepLeavesTheMark() {
        var segment = Self.segment(repRows: [Self.row(100_000), Self.row(101_000, doubtful: true), Self.row(102_000)])
        segment.setRep(0, to: DraftRep(distanceM: 500, timeMs: 99_000, rate: 28))
        #expect(segment.doubtfulReps == [1])
    }

    @Test func severalRepsAreNamed() {
        let segment = Self.segment(repRows: [Self.row(100_000, doubtful: true), Self.row(101_000, doubtful: true),
                                             Self.row(102_000), Self.row(103_000, doubtful: true)])
        #expect(segment.repsCaption == "Reps 1, 2 and 4 don't add up. Check their times and metres against your photos.")
    }

    @Test func theTotalIsPointedOutUntilItsCorrected() {
        var segment = Self.segment(totalDoubtful: true, repRows: [Self.row(100_000), Self.row(101_000)])
        #expect(segment.totalDoesntAddUp)
        segment.timeMs += 400
        #expect(!segment.totalDoesntAddUp)
    }

    @Test func aContinuousPiecesSplitsAreNamed() {
        var fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: 300_000, confidence: 1), distanceM: MonitorField(value: 1500, confidence: 1),
            splitMs: MonitorField(value: 100_000, confidence: 1), rate: MonitorField(value: 28, confidence: 1))
        fields.splitRows = [Self.row(100_000), Self.row(100_000, doubtful: true), Self.row(100_000)]
        let segment = DraftSegment(label: .main, photoJPEG: Data([0]), fields: fields)
        #expect(segment.splitsCaption == "Split 2 on the monitor doesn't add up, so it may be misread.")
        #expect(segment.doubtfulReps.isEmpty)
    }

    @Test func nothingIsSaidWhenEverythingAddsUp() {
        let segment = Self.segment(repRows: [Self.row(100_000), Self.row(101_000)])
        #expect(segment.repsCaption == nil && segment.splitsCaption == nil && !segment.totalDoesntAddUp)
    }
}
