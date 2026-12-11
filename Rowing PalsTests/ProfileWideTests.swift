//
//  ProfileWideTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The wide Profile's recent-posts strip and the wide rower Calendar's default detail (decision 118).
struct ProfileWideTests {
    // MARK: - Recent posts fill the height

    @Test func tileSideSharesTheWidthAcrossTheColumns() {
        // 5 columns, 4 gaps of 4: (580 - 16) / 5.
        #expect(ProfileWideRules.tileSide(width: 580, columns: 5, spacing: 4) == 112.8)
    }

    @Test func rowsFillTheHeightWithoutOverflowing() {
        // 112.8 tall rows 4 apart: three rows take 346.4, four take 463.2.
        #expect(ProfileWideRules.rows(height: 346.4, side: 112.8, spacing: 4) == 3)
        #expect(ProfileWideRules.rows(height: 346, side: 112.8, spacing: 4) == 2)
        #expect(ProfileWideRules.rows(height: 500, side: 112.8, spacing: 4) == 4)
    }

    @Test func thereIsAlwaysAtLeastOneRow() {
        #expect(ProfileWideRules.rows(height: 0, side: 112.8, spacing: 4) == 1)
        #expect(ProfileWideRules.rows(height: 40, side: 112.8, spacing: 4) == 1)
        #expect(ProfileWideRules.rows(height: 300, side: 0, spacing: 4) == 1)
    }

    @Test func recentPostsAreRowsTimesColumns() {
        #expect(ProfileWideRules.recentPostCount(height: 500, width: 580, columns: 5, spacing: 4) == 20)
    }

    // MARK: - The bests fill their rows

    @Test func bestsUseFourOrFiveAcrossWhicheverLeavesFewerGaps() {
        #expect(ProfileWideRules.bestsRows(count: 9) == [5, 4])
        #expect(ProfileWideRules.bestsRows(count: 8) == [4, 4])
        #expect(ProfileWideRules.bestsRows(count: 10) == [5, 5])
        #expect(ProfileWideRules.bestsRows(count: 4) == [4])
        #expect(ProfileWideRules.bestsRows(count: 12) == [4, 4, 4])
    }

    @Test func aTieGoesToFourAndAShortRowFills() {
        // 2: both leave gaps (2 or 3), four wins and the two tiles share the row.
        #expect(ProfileWideRules.bestsRows(count: 2) == [2])
        // 1 tile alone; 6: four leaves 2 gaps, five leaves 4, so 4+2.
        #expect(ProfileWideRules.bestsRows(count: 1) == [1])
        #expect(ProfileWideRules.bestsRows(count: 6) == [4, 2])
        #expect(ProfileWideRules.bestsRows(count: 0) == [])
    }

    // MARK: - The rower Calendar's default detail

    private static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/London")!
        return calendar
    }

    private static func date(_ d: Int, _ h: Int, _ m: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: 2026, month: 12, day: d, hour: h, minute: m))!
    }

    private static func practice(_ start: Date, minutes: Int = 90) -> Practice {
        Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: start,
                 endsAt: start.addingTimeInterval(Double(minutes) * 60), title: "Erg", place: nil, cancelled: false)
    }

    private static func event(_ first: String, _ last: String? = nil) -> ClubEvent {
        ClubEvent(id: UUID(), clubId: UUID(), kind: .race, name: "Head", firstDay: first, lastDay: last ?? first)
    }

    @Test func theNextUpcomingPracticeIsTheDefault() {
        let past = Self.practice(Self.date(14, 7))
        let next = Self.practice(Self.date(15, 7))
        let later = Self.practice(Self.date(16, 7))
        let route = RowerCalendarRules.defaultDetail(practices: [later, past, next], water: [], events: [Self.event("2026-12-20")],
                                                     now: Self.date(14, 19), calendar: Self.calendar)
        #expect(route == .practice(next.id))
    }

    @Test func aPracticeUnderwayStillCounts() {
        let underway = Self.practice(Self.date(14, 18), minutes: 90)
        let route = RowerCalendarRules.defaultDetail(practices: [underway], water: [], events: [],
                                                     now: Self.date(14, 18, 30), calendar: Self.calendar)
        #expect(route == .practice(underway.id))
    }

    @Test func withNoPracticeLeftTheNextEventIsTheDefault() {
        let over = Self.practice(Self.date(14, 7))
        let soon = Self.event("2026-12-19")
        let later = Self.event("2026-12-27")
        let route = RowerCalendarRules.defaultDetail(practices: [over], water: [], events: [later, soon],
                                                     now: Self.date(14, 19), calendar: Self.calendar)
        #expect(route == .event(soon.id))
    }

    @Test func anEventAlreadyOverIsNotTheDefault() {
        let over = Self.event("2026-12-10", "2026-12-12")
        let route = RowerCalendarRules.defaultDetail(practices: [], water: [], events: [over],
                                                     now: Self.date(14, 9), calendar: Self.calendar)
        #expect(route == nil)
    }

    @Test func nothingComingUpIsNoDefault() {
        #expect(RowerCalendarRules.defaultDetail(practices: [], water: [], events: [], now: Self.date(14, 9), calendar: Self.calendar) == nil)
    }

    @Test func aWaterSessionIsTheLastResort() {
        let start = Self.date(15, 7)
        let water = WaterSession(id: UUID(), clubId: UUID(), practiceId: nil, eventId: nil, title: "Water", startsAt: start,
                                 endsAt: start.addingTimeInterval(7_200), meetAt: nil, plan: nil, createdBy: nil)
        let route = RowerCalendarRules.defaultDetail(practices: [], water: [water], events: [],
                                                     now: Self.date(14, 9), calendar: Self.calendar)
        #expect(route == .rowerWaterSession(water.id))
    }
}
