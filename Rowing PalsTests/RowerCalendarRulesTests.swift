//
//  RowerCalendarRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The rower's month with the week opened (decision 115): which mark a session's chip shows, its
/// icon, how many chips fit in a day and their order; and the wide Calendar's default detail (decision 118).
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

    // MARK: Boats inside the practice (decision 123)

    @MainActor private static func boatsPlanned(seated: Bool) -> (RowerCalendarViewModel, Practice, Date) {
        let start = Self.date(15, 7)
        let practice = Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: start,
                                endsAt: start.addingTimeInterval(5400), title: "Water", place: nil)
        let session = WaterSession(id: UUID(), clubId: UUID(), practiceId: practice.id, eventId: nil, title: "Water",
                                   startsAt: start, endsAt: start.addingTimeInterval(5400), meetAt: nil, plan: nil, createdBy: nil)
        let boat = SessionBoat(id: UUID(), sessionId: session.id, name: "M1 four", boatType: .four, rigging: .stroke, seats: [])
        let row = RowerCalendarViewModel.WaterRow(session: session, myBoat: seated ? boat : nil, mySeat: seated ? 4 : nil,
                                                  boatCount: seated ? 0 : 3)
        let model = RowerCalendarViewModel()
        let day = model.calendar.startOfDay(for: start)
        model.seed(day: day, practices: [practice], answers: [:], events: [], water: [row])
        return (model, practice, day)
    }

    @MainActor @Test func foldedWaterNotCounted() {
        let (model, practice, day) = Self.boatsPlanned(seated: true)
        #expect(model.count(on: day) == 1)
        #expect(model.chips(on: day).count == 1)
        #expect(model.water(on: day).isEmpty)
        #expect(model.water(in: practice).count == 1)
    }

    @MainActor @Test func foldedDetailShowsSeat() {
        let (model, practice, _) = Self.boatsPlanned(seated: true)
        #expect(model.water(in: practice).first?.foldedDetail == "You’re at stroke in M1 four")
    }

    @MainActor @Test func foldedDetailWithoutSeat() {
        let (model, practice, _) = Self.boatsPlanned(seated: false)
        #expect(model.water(in: practice).first?.foldedDetail == "Boats planned")
    }

    @Test func wideDefaultIsThePracticeNotItsWater() {
        let start = Self.date(14, 6)
        let practice = Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: start,
                                endsAt: start.addingTimeInterval(3_600), title: "Water", place: nil)
        let water = WaterSession(id: UUID(), clubId: UUID(), practiceId: practice.id, eventId: nil, title: "Water",
                                 startsAt: start, endsAt: start.addingTimeInterval(7_200), meetAt: nil, plan: nil, createdBy: nil)
        // 07:30: the practice has finished but its boats' session runs to 08:00.
        let now = start.addingTimeInterval(5_400)
        let route = RowerCalendarRules.defaultDetail(practices: [practice], water: [water], events: [],
                                                     now: now, calendar: Self.calendar)
        #expect(route == nil)
        #expect(RowerCalendarRules.defaultDetail(practices: [practice], water: [water], events: [],
                                                 now: start, calendar: Self.calendar) == .practice(practice.id))
    }
}
