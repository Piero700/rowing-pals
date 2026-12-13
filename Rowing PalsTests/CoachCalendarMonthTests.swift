//
//  CoachCalendarMonthTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
import UIKit
@testable import Rowing_Pals

/// The coach's phone Calendar as the rower's month with the week opened (user, 2026-12-13): each
/// session a chip with how many said Available, races first, cancelled sessions left out. Also writes
/// coach-calendar-month-*.png to $TMPDIR (or $RP_SNAPSHOT_DIR) to compare with the rower's.
@MainActor
struct CoachCalendarMonthTests {
    private static let calendar = WeekStart.monday.calendar()

    private static func at(_ day: Int, _ hour: Int) -> Date {
        let monday = CalendarRules.weekStart(of: Date(), calendar: calendar)
        return calendar.date(byAdding: DateComponents(day: day, hour: hour), to: monday) ?? monday
    }

    private static func practice(_ day: Int, _ hour: Int, title: String, cancelled: Bool = false) -> Practice {
        Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: at(day, hour), endsAt: at(day, hour + 1),
                 title: title, place: "Boathouse", cancelled: cancelled)
    }

    private static func answer(_ practice: Practice, _ user: UUID, _ answer: PracticeAnswer?) -> PracticeResponse {
        PracticeResponse(practiceId: practice.id, userId: user, answer: answer, reason: nil, checkedInAt: nil)
    }

    /// Monday 06:00 erg (3 of 4 available), Monday 18:00 (cancelled), Wednesday 06:00 erg (1 available),
    /// and a race on Saturday.
    private static func seeded() -> (CoachCalendarViewModel, [Practice]) {
        let rowers = (0..<4).map { _ in UUID() }
        let morning = practice(0, 6, title: "Morning erg")
        let cancelled = practice(0, 18, title: "Evening erg", cancelled: true)
        let wednesday = practice(2, 6, title: "Steady state")
        let saturday = WorkoutRules.dayText(at(5, 0), calendar: calendar)
        let race = ClubEvent(id: UUID(), clubId: UUID(), kind: .race, name: "Durham Regatta", firstDay: saturday,
                             lastDay: saturday, place: "Durham", note: nil)
        let model = CoachCalendarViewModel()
        let audience = Set(rowers)
        model.seed(practices: [morning, cancelled, wednesday], events: [race],
                   audiences: [morning.id: audience, cancelled.id: audience, wednesday.id: audience],
                   responses: [answer(morning, rowers[0], .going), answer(morning, rowers[1], .going),
                               answer(morning, rowers[2], .going), answer(morning, rowers[3], .cant),
                               answer(wednesday, rowers[0], .going)])
        return (model, [morning, cancelled, wednesday])
    }

    // MARK: Boats and workouts inside their practice (decision 123)

    private static func water(_ practice: Practice?, _ day: Int, _ hour: Int) -> WaterSession {
        WaterSession(id: UUID(), clubId: UUID(), practiceId: practice?.id, eventId: nil, title: "Water",
                     startsAt: at(day, hour), meetAt: nil, plan: nil, createdBy: nil)
    }

    private static func folded(standalone: Bool = false) -> (CoachCalendarViewModel, Practice, WaterSession, CoachWorkout) {
        let practice = practice(1, 6, title: "Water")
        let session = water(standalone ? nil : practice, 1, standalone ? 15 : 6)
        let workout = CoachWorkout(id: UUID(), clubId: UUID(), createdBy: nil, title: "Steady",
                                   workoutDate: WorkoutRules.dayText(at(1, 0), calendar: calendar), startTime: "06:30:00",
                                   description: nil, zone: nil, testKey: nil, pieces: [], audience: .club)
        let model = CoachCalendarViewModel()
        model.seed(practices: [practice], workouts: [workout], waterSessions: [session])
        return (model, practice, session, workout)
    }

    private static var tuesday: Date { calendar.startOfDay(for: at(1, 0)) }

    @Test func foldedWaterAddsNoChip() {
        let (model, _, _, _) = Self.folded()
        #expect(model.chips(on: Self.tuesday).count == 1)
    }

    @Test func foldedWaterAddsNoDot() {
        let (model, _, _, _) = Self.folded()
        #expect(model.dotCount(on: Self.tuesday) == 1)
    }

    @Test func standaloneWaterStillAChip() {
        let (model, _, session, _) = Self.folded(standalone: true)
        #expect(model.chips(on: Self.tuesday).count == 2)
        #expect(model.waterSessions(on: Self.tuesday) == [session])
    }

    @Test func waterInPracticeListed() {
        let (model, practice, session, _) = Self.folded()
        #expect(model.water(in: practice) == [session])
        #expect(model.waterSessions(on: Self.tuesday).isEmpty)
    }

    @Test func workoutInsidePracticeNotOnItsOwn() {
        let (model, practice, _, workout) = Self.folded()
        #expect(model.otherWorkouts(on: Self.tuesday).isEmpty)
        #expect(model.workouts(in: practice) == [workout])
    }

    @Test func chipsShowHowManyAreAvailableAndLeaveCancelledOut() {
        let (model, _) = Self.seeded()
        let monday = Self.calendar.startOfDay(for: Self.at(0, 0))
        let chips = model.chips(on: monday)
        #expect(chips.count == 1)
        #expect(chips.first?.mark == .availableCount(3))
        #expect(chips.first?.time == "06:00")
        #expect(model.chips(on: Self.calendar.startOfDay(for: Self.at(2, 0))).first?.mark == .availableCount(1))
    }

    @Test func aRaceIsAChipOfItsOwn() {
        let (model, _) = Self.seeded()
        let chips = model.chips(on: Self.calendar.startOfDay(for: Self.at(5, 0)))
        #expect(chips.first?.kind == .race)
        #expect(chips.first?.mark == .availableCount(0))
    }

    @Test func todaysWeekIsOpenAndPickingADayOpensItsWeek() {
        let (model, _) = Self.seeded()
        #expect(model.openWeekStart == CalendarRules.weekStart(of: Date(), calendar: model.calendar))
        #expect(!model.isAwayFromToday)
        let weeks = model.weeks
        guard let other = weeks.first(where: { $0.first != model.openWeekStart }), let day = other.first(where: model.isInMonth) else {
            return
        }
        model.select(day)
        #expect(model.openWeekStart == other.first)
        #expect(model.isAwayFromToday)
        model.goToToday()
        #expect(!model.isAwayFromToday)
    }

    @Test func rendersThePhoneCalendar() throws {
        let (model, _) = Self.seeded()
        let view = CoachCalendarView(viewModel: model)
            .frame(width: 402, height: 874)
            .background(Tokens.Base.ground)
            .environment(\.colorScheme, .dark)
            .environment(\.layoutWidth, .compact)
            .environment(\.tabBarPlacement, .bottom)
            .environment(FloatingBarVisibility())
        let host = UIHostingController(rootView: view)
        host.safeAreaRegions = []
        let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        window.frame = CGRect(x: 0, y: 0, width: 402, height: 874)
        window.overrideUserInterfaceStyle = .dark
        window.rootViewController = host
        window.makeKeyAndVisible()
        host.view.frame = window.bounds
        host.view.layoutIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.6))
        let image = UIGraphicsImageRenderer(size: window.bounds.size).image { _ in
            host.view.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        let folder = ProcessInfo.processInfo.environment["RP_SNAPSHOT_DIR"].map { URL(fileURLWithPath: $0) }
            ?? FileManager.default.temporaryDirectory
        try #require(image.pngData()).write(to: folder.appendingPathComponent("coach-calendar-month-dark.png"))
        window.isHidden = true
    }
}
