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

    @Test func aRepWithNoTimeOrDistanceIsLeftOutButKeepsItsNumber() throws {
        let segment = try Self.segment(isInterval: true, times: "[105000, 0, 107000]", metres: "[500, 500, 0]", rates: "[30, 30, 30]")
        #expect(segment.reps.map(\.number) == [1])
    }

    @Test func splitIsRoundedFromTimeAndMetres() throws {
        let segment = try Self.segment(isInterval: true, times: "[52000]", metres: "[250]", rates: "null")
        #expect(segment.reps.first?.splitMs == 104_000)
        let odd = try Self.segment(isInterval: true, times: "[100001]", metres: "[499]", rates: "null")
        #expect(odd.reps.first?.splitMs == 100_201)
    }

    @Test func theFastestRepIsTheLowestSplitAndTheEarliestOnATie() {
        let reps = [FeedRep(number: 1, timeMs: 106_000, distanceM: 500, splitMs: 106_000, rate: nil),
                    FeedRep(number: 2, timeMs: 104_000, distanceM: 500, splitMs: 104_000, rate: nil),
                    FeedRep(number: 3, timeMs: 104_000, distanceM: 500, splitMs: 104_000, rate: nil)]
        #expect(FeedRep.fastest(in: reps)?.number == 2)
        #expect(FeedRep.fastest(in: []) == nil)
    }
}
