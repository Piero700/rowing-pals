//
//  FeedRepTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// An interval piece's reps as the feed and the post show them: time, metres, split and rate.
struct FeedRepTests {
    private static func segment(isInterval: Bool?, times: String, metres: String, rates: String) throws -> FeedPost.Segment {
        let json = """
        {"id": "\(UUID())", "label": "main", "position": 0, "distance_m": 1000, "time_ms": 211000,
         "split_ms": 105500, "monitor_photo_path": null, "is_lead": true,
         "is_interval": \(isInterval.map { "\($0)" } ?? "null"),
         "rep_times_ms": \(times), "rep_distances_m": \(metres), "rep_rates": \(rates)}
        """
        return try JSONDecoder().decode(FeedPost.Segment.self, from: Data(json.utf8))
    }

    @Test func repsZipTimesDistancesAndRates() throws {
        let segment = try Self.segment(isInterval: true, times: "[105000, 106000]", metres: "[500, 500]", rates: "[30, 31]")
        #expect(segment.reps.map(\.splitMs) == [105_000, 106_000])
        #expect(segment.reps.map(\.number) == [1, 2])
        #expect(segment.reps.map(\.rate) == [30, 31])
        #expect(segment.reps.map(\.distanceM) == [500, 500])
    }

    @Test func repsWithoutRatesShowNoRate() throws {
        let segment = try Self.segment(isInterval: true, times: "[105000, 106000]", metres: "[500, 500]", rates: "null")
        #expect(segment.reps.count == 2)
        #expect(segment.reps.allSatisfy { $0.rate == nil })
    }

    @Test func aZeroRateIsUnread() throws {
        let segment = try Self.segment(isInterval: true, times: "[105000, 106000]", metres: "[500, 500]", rates: "[0, 31]")
        #expect(segment.reps.map(\.rate) == [nil, 31])
    }

    @Test func continuousPieceHasNoReps() throws {
        let segment = try Self.segment(isInterval: false, times: "null", metres: "null", rates: "null")
        #expect(segment.reps.isEmpty)
        let unknown = try Self.segment(isInterval: nil, times: "[105000]", metres: "[500]", rates: "null")
        #expect(unknown.reps.isEmpty)
    }

    /// A rep with no time or metres means not every rep is there: no table (user, 2026-12-11).
    @Test func aRepWithNoTimeOrDistanceMeansNoTable() throws {
        let segment = try Self.segment(isInterval: true, times: "[105000, 0, 107000]", metres: "[500, 500, 0]", rates: "[30, 30, 30]")
        #expect(segment.reps.isEmpty)
    }

    @Test func splitIsRoundedFromTimeAndMetres() {
        let quarter = FeedRep.make(isInterval: true, timesMs: [52000], distancesM: [250], rates: nil)
        #expect(quarter.first?.splitMs == 104_000)
        let odd = FeedRep.make(isInterval: true, timesMs: [100001], distancesM: [499], rates: nil)
        #expect(odd.first?.splitMs == 100_201)
    }

    // MARK: Every rep there, or none shown (user, 2026-12-11)

    private static func fiveK(times: [Int], metres: [Int]) -> [FeedRep] {
        FeedRep.make(isInterval: true, timesMs: times, distancesM: metres, rates: nil, pieceDistanceM: 5000)
    }

    @Test func aTenByFiveHundredNeverShowsMoreThanTenReps() {
        // 15 rows posted: reps 1-8, then a second screen's 3-10 read again with one row lost.
        let firstScreen = (1...8).map { 100_000 + $0 * 100 }
        let secondScreen = (4...10).map { 100_000 + $0 * 100 }
        let reps = Self.fiveK(times: firstScreen + secondScreen, metres: Array(repeating: 500, count: 15))
        #expect(reps.count == 10)
        #expect(reps.map(\.timeMs) == (1...10).map { 100_000 + $0 * 100 })
        #expect(reps.map(\.number) == Array(1...10))
    }

    @Test func repsMissingFromThePhotosShowNoTable() {
        // 8 of a 10 × 500m: no table, never made-up rows — the post shows the summary.
        #expect(Self.fiveK(times: (1...8).map { 100_000 + $0 }, metres: Array(repeating: 500, count: 8)).isEmpty)
        // The first 4 of a 20 × 1:00 (metres differ, the times don't reach the 20:00).
        let four = FeedRep.make(isInterval: true, timesMs: Array(repeating: 60_000, count: 4),
                                distancesM: [290, 288, 291, 287], rates: nil, pieceDistanceM: 5800, pieceTimeMs: 1_200_000)
        #expect(four.isEmpty)
    }

    @Test func timedRepsShowWhenTheirTimesMakeThePiece() {
        // 5 × 5min: every rep's metres differ; their times add up to the piece's 25:00.
        let reps = FeedRep.make(isInterval: true, timesMs: Array(repeating: 300_000, count: 5),
                                distancesM: [1400, 1410, 1395, 1402, 1388], rates: nil,
                                pieceDistanceM: 6995, pieceTimeMs: 1_500_000)
        #expect(reps.count == 5)
    }

    @Test func thePostSaysWhenItWentUp() {
        var calendar = Calendar(identifier: .gregorian)
        let london = TimeZone(identifier: "Europe/London") ?? .gmt
        calendar.timeZone = london
        let date = calendar.date(from: DateComponents(year: 2026, month: 12, day: 3, hour: 18, minute: 42)) ?? Date()
        #expect(PostDetailViewModel.postedLabel(date, calendar: calendar, timeZone: london) == "Posted Thu 3 Dec 2026 at 18:42")
    }

    @Test func theFastestRepIsTheLowestSplitAndTheEarliestOnATie() {
        let reps = [FeedRep(number: 1, timeMs: 106_000, distanceM: 500, splitMs: 106_000, rate: nil),
                    FeedRep(number: 2, timeMs: 104_000, distanceM: 500, splitMs: 104_000, rate: nil),
                    FeedRep(number: 3, timeMs: 104_000, distanceM: 500, splitMs: 104_000, rate: nil)]
        #expect(FeedRep.fastest(in: reps)?.number == 2)
        #expect(FeedRep.fastest(in: []) == nil)
    }
}
