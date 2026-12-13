//
//  PracticeFoldTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Boats planned for a practice are drawn inside it, not as a second calendar item (decision 123).
struct PracticeFoldTests {
    private static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/London") ?? .current
        return calendar
    }()

    private static func at(_ hour: Int, _ minute: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: 2026, month: 12, day: 16, hour: hour, minute: minute)) ?? .distantPast
    }

    private static func practice(cancelled: Bool = false) -> Practice {
        Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: at(6), endsAt: at(8), title: "Water",
                 place: nil, cancelled: cancelled, squadIds: [])
    }

    private static func water(_ practice: Practice?, hour: Int = 6) -> WaterSession {
        WaterSession(id: UUID(), clubId: UUID(), practiceId: practice?.id, eventId: nil, title: "Water",
                     startsAt: at(hour), meetAt: "06:00", plan: nil, createdBy: nil)
    }

    private static func workout(_ time: String?) -> CoachWorkout {
        CoachWorkout(id: UUID(), clubId: UUID(), createdBy: nil, title: "Steady", workoutDate: "2026-12-16",
                     startTime: time, description: nil, zone: nil, testKey: nil, pieces: [], audience: .club)
    }

    @Test func linkedSessionBelongsToPractice() {
        let practice = Self.practice()
        let session = Self.water(practice)
        #expect(PracticeFold.owner(of: session, in: [practice]) == practice)
        #expect(PracticeFold.standalone([session], practices: [practice]).isEmpty)
        #expect(PracticeFold.sessions(in: practice, from: [session]) == [session])
    }

    @Test func unlinkedSessionIsStandalone() {
        let practice = Self.practice()
        let session = Self.water(nil)
        #expect(PracticeFold.owner(of: session, in: [practice]) == nil)
        #expect(PracticeFold.standalone([session], practices: [practice]) == [session])
        #expect(PracticeFold.sessions(in: practice, from: [session]).isEmpty)
    }

    @Test func cancelledPracticeLeavesWaterStandalone() {
        let practice = Self.practice(cancelled: true)
        let session = Self.water(practice)
        #expect(PracticeFold.owner(of: session, in: [practice]) == nil)
        #expect(PracticeFold.standalone([session], practices: [practice]) == [session])
        #expect(PracticeFold.sessions(in: practice, from: [session]).isEmpty)
    }

    @Test func practiceOutsideLoadedListLeavesWaterStandalone() {
        let session = Self.water(Self.practice())
        #expect(PracticeFold.standalone([session], practices: [Self.practice()]) == [session])
    }

    @Test func twoSessionsBothFold() {
        let practice = Self.practice()
        let later = Self.water(practice, hour: 7)
        let earlier = Self.water(practice, hour: 6)
        #expect(PracticeFold.sessions(in: practice, from: [later, earlier]) == [earlier, later])
        #expect(PracticeFold.standalone([later, earlier], practices: [practice]).isEmpty)
    }

    @Test func workoutInsideTimeFolds() {
        let inside = Self.workout("07:30:00")
        let untimed = Self.workout(nil)
        #expect(PracticeFold.workoutsInside(Self.practice(), from: [inside, untimed], calendar: Self.calendar) == [inside])
    }

    @Test func workoutAtEndTimeDoesNot() {
        let atEnd = Self.workout("08:00:00")
        let atStart = Self.workout("06:00:00")
        #expect(PracticeFold.workoutsInside(Self.practice(), from: [atEnd, atStart], calendar: Self.calendar) == [atStart])
    }
}
