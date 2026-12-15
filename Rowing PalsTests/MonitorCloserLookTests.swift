//
//  MonitorCloserLookTests.swift
//  Rowing PalsTests
//

import CoreGraphics
import Foundation
import Testing
@testable import Rowing_Pals

/// Readings that iOS 27.2's Vision gets wrong on the sample photos (2026-12-15): a split that lost
/// its decimal point, and a wrong digit in a row whose own sums then don't come out, settled by
/// reading the table again closer in.
struct MonitorCloserLookTests {
    private static func observation(_ text: String, x: CGFloat, y: CGFloat, width: CGFloat = 0.07) -> RecognizedTextObservation {
        RecognizedTextObservation(text: text, boundingBox: CGRect(x: x, y: y - 0.01, width: width, height: 0.02), confidence: 1)
    }

    private static func row(_ time: String, _ metres: String, _ split: String, _ rate: String, y: CGFloat) -> [RecognizedTextObservation] {
        [
            observation(time, x: 0.25, y: y),
            observation(metres, x: 0.39, y: y),
            // Split and rate in one observation, as Vision often returns them.
            observation("\(split) \(rate)", x: 0.47, y: y, width: 0.14),
        ]
    }

    private static func table(_ rows: [[RecognizedTextObservation]]) -> [RecognizedTextObservation] {
        [observation("time meter", x: 0.27, y: 0.64, width: 0.17)] + rows.flatMap { $0 }
    }

    /// The end of IMG_0898: the last row is 1:43.7 for both time and split.
    private static func reps(lastTime: String, lastSplit: String) -> [RecognizedTextObservation] {
        table([
            row("34:40.1", "10000", "1:44.0", "29", y: 0.61),
            row("1:48.5", "500", "1:48.5", "29", y: 0.58),
            row(lastTime, "500", lastSplit, "30", y: 0.55),
        ])
    }

    // MARK: A lost decimal point

    @Test func aSplitThatLostItsPointIsReadAsSecondsAndATenth() {
        // IMG_0866: "1:51.7" came back as "1:517" and read as 9:37.0.
        let fields = MonitorParser.parse(Self.table([
            Self.row("37:14.6", "10000", "1:517", "26", y: 0.61),
            Self.row("3:52.4", "1000", "1:56.2", "27", y: 0.58),
        ]))
        #expect(fields.splitMs.value == 111_700)
        #expect(fields.elapsedTimeMs.value == 2_234_600)
    }

    @Test func aTimeOverAnHourThatLostItsPointIsReadToo() {
        let fields = MonitorParser.parse(Self.table([Self.row("1:01:289", "14017", "2:11.5", "19", y: 0.61)]))
        #expect(fields.elapsedTimeMs.value == 3_688_900)
    }

    @Test func secondsOfSixtyOrMoreAreNeverRead() {
        let fields = MonitorParser.parse(Self.table([Self.row("37:14.6", "10000", "1:717", "26", y: 0.61)]))
        #expect(fields.splitMs.value == nil)
        #expect(fields.elapsedTimeMs.value == 2_234_600)
    }

    // MARK: When to look again

    @Test func aTableThatAddsUpIsReadOnce() {
        #expect(MonitorParser.tableToReadAgain(Self.reps(lastTime: "1:43.7", lastSplit: "1:43.7")) == nil)
        // A 2k's rows: running metres, each split's own time.
        #expect(MonitorParser.tableToReadAgain(Self.table([
            Self.row("7:18.1", "2000", "1:49.5", "23", y: 0.61),
            Self.row("1:47.4", "500", "1:47.4", "23", y: 0.58),
            Self.row("1:51.9", "1000", "1:51.9", "23", y: 0.55),
        ])) == nil)
        // A timed piece's rows: running time, each split's own metres.
        #expect(MonitorParser.tableToReadAgain(Self.table([
            Self.row("10:00.0", "2214", "2:15.5", "18", y: 0.61),
            Self.row("5:00.0", "1092", "2:17.3", "18", y: 0.58),
            Self.row("10:00.0", "1122", "2:13.6", "19", y: 0.55),
        ])) == nil)
        // Not a monitor at all.
        #expect(MonitorParser.tableToReadAgain([Self.observation("Hello", x: 0.2, y: 0.5)]) == nil)
    }

    @Test func aRowThatDoesntAddUpIsReadAgain() throws {
        let table = try #require(MonitorParser.tableToReadAgain(Self.reps(lastTime: "1:43.3", lastSplit: "1:43.7")))
        // All the rows, with the header above them left out.
        #expect(table.region.minY < 0.54 && table.region.maxY > 0.62 && table.region.maxY < 0.645)
        #expect(table.region.minX < 0.25 && table.region.maxX > 0.61)
        #expect(abs(table.textHeight - 0.02) < 0.001)
    }

    // MARK: Settling it

    @Test func theReadingThatAddsUpReplacesTheWrongOne() {
        // The time's 7 was read as a 3; the closer looks read it right.
        let first = Self.reps(lastTime: "1:43.3", lastSplit: "1:43.7")
        let closer = Self.reps(lastTime: "1:43,7", lastSplit: "1:43.7")
        let rows = MonitorParser.intervalRows(MonitorParser.settled(first, by: [closer, closer]))
        #expect(rows.last?.timeMs == 103_700)
        #expect(rows.last?.splitMs == 103_700)
        #expect(rows.last?.rate == 30)
    }

    @Test func aWrongSplitGluedToItsRateIsReplacedAndTheRateKept() {
        let first = Self.reps(lastTime: "1:43.7", lastSplit: "1:48.7")
        let closer = Self.reps(lastTime: "1:43.7", lastSplit: "1:43.7")
        let rows = MonitorParser.intervalRows(MonitorParser.settled(first, by: [closer]))
        #expect(rows.last?.splitMs == 103_700)
        #expect(rows.last?.rate == 30)
    }

    @Test func aWrongTotalTimeIsReplaced() {
        // IMG_0648: 6:55.7 read as 6:55.3, which 2000 m at 1:43.9 can't give.
        func screen(_ total: String) -> [RecognizedTextObservation] {
            Self.table([
                Self.row(total, "2000", "1:43.9", "24", y: 0.61),
                Self.row("3:26.8", "1000", "1:43.4", "24", y: 0.58),
                Self.row("3:28.9", "1000", "1:44.4", "24", y: 0.55),
            ])
        }
        #expect(MonitorParser.tableToReadAgain(screen("6:55.7")) == nil)
        let settled = MonitorParser.settled(screen("6:55.3"), by: [screen("6:55.7"), screen("6:55.7")])
        #expect(MonitorParser.parse(settled).elapsedTimeMs.value == 415_700)
    }

    @Test func nothingIsChangedWhenNoReadingAddsUpOrTwoDoEqually() {
        let first = Self.reps(lastTime: "1:45.5", lastSplit: "1:46.5")
        // The closer look is no better.
        #expect(MonitorParser.settled(first, by: [first]).map(\.text) == first.map(\.text))
        // One look says both are 1:45.5, the other that both are 1:46.5: no winner, no guess.
        let split = MonitorParser.settled(first, by: [
            Self.reps(lastTime: "1:45.5", lastSplit: "1:45.5"), Self.reps(lastTime: "1:46.5", lastSplit: "1:46.5"),
        ])
        #expect(split.map(\.text) == first.map(\.text))
    }

    @Test func rowsThatAddUpAreLeftAlone() {
        let first = Self.reps(lastTime: "1:43.7", lastSplit: "1:43.7")
        let closer = Self.reps(lastTime: "1:43.3", lastSplit: "1:43.3")
        #expect(MonitorParser.settled(first, by: [closer, closer]).map(\.text) == first.map(\.text))
    }
}
