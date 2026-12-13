//
//  AvailabilityViewModelTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Who's available's groups open and close, and its practice headings (decision 123).
@MainActor
struct AvailabilityViewModelTests {
    @Test func togglesSurviveWeekChange() {
        let model = AvailabilityViewModel()
        model.toggleWeek(.seniorMen)
        model.toggleList(.noviceWomen)
        model.week = .this
        #expect(model.closedWeekGroups == [.seniorMen])
        #expect(model.closedListGroups == [.noviceWomen])
        model.toggleWeek(.seniorMen)
        #expect(model.closedWeekGroups.isEmpty)
    }

    @Test func columnLabels() throws {
        let model = AvailabilityViewModel()
        let calendar = model.calendar
        let monday = try #require(calendar.date(from: DateComponents(year: 2026, month: 12, day: 14, hour: 6, minute: 30)))
        let wednesday = try #require(calendar.date(from: DateComponents(year: 2026, month: 12, day: 16, hour: 14)))
        func practice(_ start: Date) -> Practice {
            Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: start, endsAt: start.addingTimeInterval(3600),
                     title: "Water", place: nil, cancelled: false, squadIds: [])
        }
        #expect(model.columnLabel(practice(monday)) == .init(day: "Mon", part: "AM"))
        #expect(model.columnLabel(practice(wednesday)) == .init(day: "Wed", part: "PM"))
    }
}
