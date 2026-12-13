//
//  IntervalDetectionTests.swift
//  Rowing PalsTests
//
//  Telling an interval workout from one continuous piece (user, 2026-12-13): a rest row or reps of
//  one distance on a screen, screens joining whichever way each was read and in either order, the
//  rower's answer on Review, and an interval total never offered as a test.
//

import CoreGraphics
import Foundation
import Testing
@testable import Rowing_Pals

@MainActor
struct IntervalDetectionTests {
    // MARK: - Rows

    /// Rep `n` of a 10 × 500m: 500 m, a little over 1:40.
    private static func rep(_ n: Int) -> MonitorRow {
        MonitorRow(timeMs: 100_000 + n * 100, distanceM: 500, splitMs: 100_000 + n * 100, rate: 24)
    }

    private static let tenRepsTimeMs = (1...10).reduce(0) { $0 + 100_000 + $1 * 100 }

    private static func fields(total: (Int, Int), interval: Bool, rows: [MonitorRow]) -> ParsedMonitorFields {
        var fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: total.1, confidence: 1),
            distanceM: MonitorField(value: total.0, confidence: 1),
            splitMs: MonitorField(value: 100_500, confidence: 1),
            rate: MonitorField(value: 24, confidence: 1),
            repDistanceM: interval ? 500 : nil,
            isIntervalWorkout: interval)
        if interval { fields.repRows = rows } else { fields.splitRows = rows }
        return fields
    }

    // MARK: - Rest rows

    @Test func restRowsAreRecognised() {
        #expect(MonitorParser.isRestText("r50"))
        #expect(MonitorParser.isRestText("r621"))
        #expect(MonitorParser.isRestText("r3:00 15"))
        #expect(MonitorParser.isRestText(" r :20"))
        #expect(!MonitorParser.isRestText("1:47.4"))
        #expect(!MonitorParser.isRestText("500"))
        #expect(!MonitorParser.isRestText("meter"))
    }

    private static func observation(_ text: String, x: CGFloat, y: CGFloat) -> RecognizedTextObservation {
        RecognizedTextObservation(text: text, boundingBox: CGRect(x: x - 0.025, y: y - 0.005, width: 0.05, height: 0.01),
                                  confidence: 1)
    }

    @Test func aRestRowMakesAScreenIntervalsWithoutItsTitle() {
        // The bottom of a 10 × 500m's list, its title not read: two reps, then the rest row.
        let observations = [
            Self.observation("time", x: 0.32, y: 0.61), Self.observation("meter", x: 0.39, y: 0.61),
            Self.observation("17:25.0", x: 0.32, y: 0.58), Self.observation("5000", x: 0.39, y: 0.58),
            Self.observation("1:44.5", x: 0.45, y: 0.58), Self.observation("24", x: 0.50, y: 0.58),
            Self.observation("1:44.0", x: 0.32, y: 0.55), Self.observation("500", x: 0.39, y: 0.55),
            Self.observation("1:44.0", x: 0.45, y: 0.55), Self.observation("24", x: 0.50, y: 0.55),
            Self.observation("1:43.0", x: 0.32, y: 0.52), Self.observation("500", x: 0.39, y: 0.52),
            Self.observation("1:43.0", x: 0.45, y: 0.52), Self.observation("25", x: 0.50, y: 0.52),
            Self.observation("r700", x: 0.32, y: 0.49),
        ]
        #expect(MonitorParser.parse(observations).isInterval)

        // The same screen without the rest row reads as a continuous piece.
        #expect(!MonitorParser.parse(Array(observations.dropLast())).isInterval)
    }

    // MARK: - Reps of one distance

    @Test func repsOfOneDistanceMakeAScreenIntervals() {
        let read = MonitorParser.withRepsFromRows(
            Self.fields(total: (5000, Self.tenRepsTimeMs), interval: false, rows: []),
            rows: (1...8).map(Self.rep))
        #expect(read.isInterval)
        #expect(read.repDistanceM == 500)
    }

    @Test func aContinuousPieceStaysOnePiece() {
        let continuous = Self.fields(total: (2000, 438_100), interval: false, rows: [])
        // Its metres run up.
        let running = [500, 1000, 1500, 2000].map { MonitorRow(timeMs: 110_000, distanceM: $0, splitMs: 110_000, rate: 23) }
        #expect(!MonitorParser.withRepsFromRows(continuous, rows: running).isInterval)
        // A monitor that shows each split's own metres, the whole list on one screen: no rest row,
        // so not intervals.
        let ownMetres = (1...4).map { _ in MonitorRow(timeMs: 110_000, distanceM: 500, splitMs: 110_000, rate: 23) }
        #expect(!MonitorParser.withRepsFromRows(continuous, rows: ownMetres).isInterval)
        // A timed piece's running time doubles: not reps, however its metres read.
        let timed = [300_000, 600_000, 900_000].map { MonitorRow(timeMs: $0, distanceM: 1000, splitMs: 150_000, rate: 20) }
        #expect(!MonitorParser.withRepsFromRows(Self.fields(total: (6000, 1_800_000), interval: false, rows: []),
                                                rows: timed).isInterval)
    }

    // MARK: - Joining screens of one workout

    private static func model(_ stubs: [Data: ParsedMonitorFields]) -> ReviewSheetViewModel {
        let model = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false, startsBlank: false)
        model.fieldReader = { stubs[$0]! }
        return model
    }

    /// Screen A shows reps 1–8 and its title; screen B reps 7–10 and, read alone, looks like one piece.
    private static var twoScreens: (a: ParsedMonitorFields, b: ParsedMonitorFields) {
        (Self.fields(total: (5000, tenRepsTimeMs), interval: true, rows: (1...8).map(rep)),
         Self.fields(total: (5000, tenRepsTimeMs), interval: false, rows: (7...10).map(rep)))
    }

    @Test func screensJoinAsIntervalsWhicheverIsAddedFirst() async {
        let a = Data([1]), b = Data([2])
        for photos in [[a, b], [b, a]] {
            let model = Self.model([a: Self.twoScreens.a, b: Self.twoScreens.b])
            await model.addInitialPhotos(photos)
            #expect(model.segments.count == 1)
            #expect(model.segments[0].isInterval)
            #expect(model.segments[0].postedReps.count == 10)
            #expect(model.segments[0].photos.count == 2)
        }
    }

    @Test func joiningByHandKeepsTheRepsWhenOneScreenReadAsOnePiece() async {
        let a = Data([1]), b = Data([2])
        // A total read a tenth out on one screen, so they don't join on their own.
        let onePiece = Self.fields(total: (5000, Self.tenRepsTimeMs + 100), interval: false, rows: (7...10).map(Self.rep))
        let model = Self.model([a: onePiece, b: Self.twoScreens.a])
        await model.addInitialPhotos([a, b])
        #expect(model.segments.count == 2)
        model.joinWithPrevious(model.segments[1].id)
        #expect(model.segments.count == 1)
        #expect(model.segments[0].isInterval)
        #expect(model.segments[0].reps.count == 10)
    }

    // MARK: - The rower's answer

    @Test func sayingItWasIntervalsTurnsTheRowsIntoReps() async {
        let a = Data([1])
        let model = Self.model([a: Self.fields(total: (5000, Self.tenRepsTimeMs), interval: false,
                                                rows: (1...10).map(Self.rep))])
        await model.addInitialPhotos([a])
        #expect(!model.segments[0].isInterval)
        #expect(!model.segments[0].intervalAnswered)

        model.segments[0].setInterval(true)
        #expect(model.segments[0].intervalAnswered)
        #expect(model.segments[0].isInterval)
        #expect(model.segments[0].repDistanceM == 500)
        #expect(model.segments[0].postedReps.count == 10)
        #expect(model.segments[0].postedSplitRowsMs == nil)

        model.segments[0].setInterval(false)
        #expect(!model.segments[0].isInterval)
        #expect(model.segments[0].postedReps.isEmpty)
    }

    @Test func anAnsweredPieceStaysOnePieceWhenAnotherScreenIsAdded() async {
        let a = Data([1]), b = Data([2])
        let model = Self.model([a: Self.twoScreens.b, b: Self.twoScreens.a])
        await model.addInitialPhotos([a])
        model.segments[0].setInterval(false)
        await model.addPhoto(b)
        #expect(model.segments.count == 1)
        #expect(!model.segments[0].isInterval)
    }

    // MARK: - Never a test time

    @Test func anIntervalTotalIsNeverOfferedAsATest() async {
        let a = Data([1])
        let model = Self.model([a: Self.fields(total: (5000, Self.tenRepsTimeMs), interval: true,
                                                rows: (1...10).map(Self.rep))])
        await model.addInitialPhotos([a])
        #expect(model.detectedTest == nil)
        #expect(model.autoRankedResults.allSatisfy { $0.key != "5k" })

        model.sessionKind = SessionKind.allCases.first { $0.id == "5k" } ?? .training
        #expect(model.postBlocker?.contains("Intervals can't be") == true)

        model.segments[0].setInterval(false)
        #expect(model.postBlocker == nil)
    }
}
