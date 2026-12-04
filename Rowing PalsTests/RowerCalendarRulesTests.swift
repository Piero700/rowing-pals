//
//  RowerCalendarRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The rower's month with the week opened (decision 114): which mark a session's chip shows, its
/// icon, how many chips fit in a day and their order.
struct RowerCalendarRulesTests {
    private static func practice(title: String?, kind: PracticeKind = .practice) -> Practice {
        let start = Date(timeIntervalSince1970: 1_800_000_000)
        return Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: start, endsAt: start.addingTimeInterval(5400),
                        title: title, place: nil, kind: kind)
    }

    private static func chip(_ time: String?, _ kind: RowerDayChipModel.Kind = .session(.stopwatch)) -> RowerDayChipModel {
        RowerDayChipModel(time: time, kind: kind, mark: .none)
    }

    @Test func anAnswerShowsUntilTheRegisterIsTaken() {
        #expect(RowerCalendarRules.mark(answer: .going, attendance: nil, isPast: false) == .available)
        #expect(RowerCalendarRules.mark(answer: .cant, attendance: nil, isPast: false) == .cant)
        #expect(RowerCalendarRules.mark(answer: nil, attendance: nil, isPast: false) == .open)
        #expect(RowerCalendarRules.mark(answer: .going, attendance: .absent, isPast: true) == .missed)
        #expect(RowerCalendarRules.mark(answer: nil, attendance: .late, isPast: true) == .attended)
        #expect(RowerCalendarRules.mark(answer: nil, attendance: nil, isPast: true) == .none)
    }

    @Test func eachKindOfSessionHasItsIcon() {
        #expect(RowerCalendarRules.icon(for: Self.practice(title: "Weights", kind: .weights)) == .dumbbell)
        #expect(RowerCalendarRules.icon(for: Self.practice(title: "Circuits", kind: .mixed)) == .dumbbell)
        #expect(RowerCalendarRules.icon(for: Self.practice(title: "Water")) == .water)
        #expect(RowerCalendarRules.icon(for: Self.practice(title: "Erg")) == .stopwatch)
    }

    @Test func aDayShowsThreeChipsAndCountsTheRest() {
        let four = ["06:30", "12:00", "17:00", "19:00"].map { Self.chip($0) }
        let visible = RowerCalendarRules.visible(four)
        #expect(visible.shown.count == 3)
        #expect(visible.overflow == 1)
        #expect(RowerCalendarRules.visible(Array(four.prefix(2))).overflow == 0)
    }

    @Test func aRaceComesFirstThenTheSessionsByTime() {
        let start = Date(timeIntervalSince1970: 1_800_000_000)
        let race = Self.chip(nil, .race)
        let ordered = RowerCalendarRules.orderedChips(
            races: [race],
            timed: [(start.addingTimeInterval(3600), Self.chip("08:00")), (start, Self.chip("07:00"))]
        )
        #expect(ordered.map(\.time) == [nil, "07:00", "08:00"])
        #expect(ordered.first?.kind == .race)
    }
}
