//
//  DayChipTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The named sessions drawn inside a day of the wide Calendar's month (decision 118).
@MainActor
struct DayChipTests {
    private let c = { (t: String) in DayChip(kind: .practice, text: t) }

    @Test func fitsAllWhenRoom() {
        let r = DayChipRules.visible([c("A"), c("B")], fitting: 3)
        #expect(r.shown.count == 2 && r.more == 0)
    }

    @Test func fitsExactlyWithoutACount() {
        let r = DayChipRules.visible([c("A"), c("B"), c("C")], fitting: 3)
        #expect(r.shown.count == 3 && r.more == 0)
    }

    @Test func overflowShowsPlusCount() {
        let r = DayChipRules.visible((1...6).map { c("\($0)") }, fitting: 3)
        #expect(r.shown.map(\.text) == ["1", "2"] && r.more == 4)
    }

    @Test func zeroRoomShowsOnlyCount() {
        let r = DayChipRules.visible([c("A")], fitting: 0)
        #expect(r.shown.isEmpty && r.more == 1)
    }

    @Test func oneLineOfRoomShowsOnlyTheCount() {
        let r = DayChipRules.visible([c("A"), c("B")], fitting: 1)
        #expect(r.shown.isEmpty && r.more == 2)
    }

    @Test func nothingToShowIsEmpty() {
        let r = DayChipRules.visible([], fitting: 0)
        #expect(r.shown.isEmpty && r.more == 0)
    }

    // MARK: - Long names take two lines

    @Test func aLongNameCostsTwoLines() {
        #expect(DayChipRules.lines(for: c("Ergs 06:30"), charsPerLine: 12) == 1)
        #expect(DayChipRules.lines(for: c("Fours Head of the River"), charsPerLine: 12) == 2)
    }

    @Test func linesBudgetCountsTwoLineChipsTwice() {
        let long = c("Fours Head of the River")
        // 4 lines: long (2) + short (1) fit exactly.
        let fits = DayChipRules.visible([long, c("Ergs")], lines: 4, charsPerLine: 12)
        #expect(fits.shown.count == 2 && fits.more == 0)
        // 3 lines, three chips of 1, 2, 1: the last line is kept for "+N", so only the first fits.
        let tight = DayChipRules.visible([c("A"), long, c("B")], lines: 3, charsPerLine: 12)
        #expect(tight.shown.map(\.text) == ["A"] && tight.more == 2)
        let none = DayChipRules.visible([long], lines: 1, charsPerLine: 12)
        #expect(none.shown.isEmpty && none.more == 1)
    }

    // MARK: - The coach's day

    /// The view model's own calendar, so a day is the same day for both.
    private static var calendar: Calendar { WeekStart.monday.calendar() }

    private static func date(_ d: Int, _ h: Int = 0, _ min: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: 2026, month: 10, day: d, hour: h, minute: min))!
    }

    @Test func chipsOrderEventsFirstThenByTime() {
        let clubId = UUID()
        let viewModel = CoachCalendarViewModel()
        let water = WaterSession(id: UUID(), clubId: clubId, practiceId: nil, eventId: nil, title: "Steady", startsAt: Self.date(20, 16),
                                 endsAt: Self.date(20, 17, 30), meetAt: nil, plan: nil, createdBy: nil)
        let practice = Practice(id: UUID(), clubId: clubId, seriesId: nil, startsAt: Self.date(20, 6, 30),
                                endsAt: Self.date(20, 8), title: "Ergs", place: nil)
        let race = ClubEvent(id: UUID(), clubId: clubId, kind: .race, name: "Fours Head", firstDay: "2026-10-20", lastDay: "2026-10-20",
                             place: nil, note: nil, asksAvailability: false, squadIds: [])
        viewModel.show(practices: [practice], workouts: [], events: [race], waterSessions: [water])
        let chips = viewModel.chips(on: Self.date(20))
        #expect(chips.map(\.text) == ["Fours Head", "Ergs 06:30", "Water 16:00"])
        #expect(chips.map(\.kind) == [.event, .practice, .water])
    }

    @Test func aWorkoutChipIsItsTitleAndSitsByItsTime() {
        let viewModel = CoachCalendarViewModel()
        let practice = Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: Self.date(21, 7),
                                endsAt: Self.date(21, 8), title: "Ergs", place: nil)
        let timed = CoachWorkout(id: UUID(), clubId: UUID(), createdBy: nil, title: "3×2k", workoutDate: "2026-10-21", startTime: "06:00:00",
                                 description: nil, zone: nil, testKey: nil, pieces: [], audience: .club)
        let untimed = CoachWorkout(id: UUID(), clubId: UUID(), createdBy: nil, title: "UT2 hour", workoutDate: "2026-10-21", startTime: nil,
                                   description: nil, zone: nil, testKey: nil, pieces: [], audience: .club)
        viewModel.show(practices: [practice], workouts: [untimed, timed], events: [], waterSessions: [])
        #expect(viewModel.chips(on: Self.date(21)).map(\.text) == ["3×2k", "Ergs 07:00", "UT2 hour"])
        #expect(viewModel.chips(on: Self.date(22)).isEmpty)
    }

    @Test func aCancelledPracticeHasNoChip() {
        let viewModel = CoachCalendarViewModel()
        let practice = Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: Self.date(20, 6, 30),
                                endsAt: Self.date(20, 8), title: "Ergs", place: nil, cancelled: true)
        viewModel.show(practices: [practice], workouts: [], events: [], waterSessions: [])
        #expect(viewModel.chips(on: Self.date(20)).isEmpty)
    }
}
