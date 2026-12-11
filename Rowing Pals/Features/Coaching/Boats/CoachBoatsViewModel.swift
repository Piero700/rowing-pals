//
//  CoachBoatsViewModel.swift
//  Rowing Pals
//

import Foundation
import PaceEngine

/// The coach's Boats tab (CoachBoats, CoachSavedBoats; decisions 67, 70): today's and upcoming
/// water sessions with their boats, who's going to the next one but not in a boat yet, and the
/// club's saved boats.
@MainActor
@Observable
final class CoachBoatsViewModel {
    enum Tab: Int { case sessions, saved }

    var tab: Tab = .sessions
    private(set) var sessions: [WaterSession] = []
    private(set) var boats: [UUID: [SessionBoat]] = [:]
    private(set) var savedBoats: [SavedBoat] = []
    private(set) var names: [UUID: String] = [:]
    /// Each rower's predicted 2k in seconds, from the roster as the crew editor loads it.
    private(set) var predictions: [UUID: Double] = [:]
    /// The next session's rowers who said they can go but aren't in a boat.
    private(set) var unseated: (session: WaterSession, people: [ClubMember])?
    private(set) var hasLoaded = false
    var errorMessage: String?

    private var calendar: Calendar { .current }

    var today: [WaterSession] { sessions.filter { calendar.isDateInToday($0.startsAt) } }
    var upcoming: [WaterSession] { sessions.filter { !calendar.isDateInToday($0.startsAt) } }

    /// "4 boats · 12 rowers".
    func summary(of sessions: [WaterSession]) -> String {
        let all = sessions.flatMap { boats[$0.id] ?? [] }
        let rowers = Set(all.flatMap { $0.seats.map(\.userId) }).count
        return "\(all.count) boat\(all.count == 1 ? "" : "s") · \(rowers) rower\(rowers == 1 ? "" : "s")"
    }

    /// "Sat 17 Oct · 07:00".
    func when(_ session: WaterSession) -> String {
        "\(CalendarRules.dayLabel(session.startsAt, calendar: calendar)) · \(CalendarRules.time(session.startsAt, calendar: calendar))"
    }

    /// A boat tile's state on the wide Boats screen: "Full · avg 2k 6:40" (the crew's average
    /// predicted 2k, left off when nobody has one), or "2 seats empty".
    func tileStatus(_ boat: SessionBoat) -> String {
        let seatNumbers = Set(BoatRules.seats(boat.boatType))
        let filled = Set(boat.seats.map(\.seat)).intersection(seatNumbers).count
        let empty = seatNumbers.count - filled
        guard empty == 0 else { return "\(empty) seat\(empty == 1 ? "" : "s") empty" }
        let seats = Dictionary(boat.seats.map { ($0.seat, $0.userId) }, uniquingKeysWith: { first, _ in first })
        let average = CrewRules.averages(seats: seats, predictions: predictions, setup: boat.setup).crew
        return average == "—" ? "Full" : "Full · avg 2k \(average)"
    }

    func load() async {
        do {
            let start = calendar.startOfDay(for: Date())
            async let sessionsTask = BoatService.sessions(from: start)
            async let savedTask = BoatService.savedBoats()
            async let membersTask = CalendarService.members()
            async let rosterTask = try? CoachingService.roster()
            let (sessions, saved, members, roster) = try await (sessionsTask, savedTask, membersTask, rosterTask)
            let boats = try await BoatService.boats(ofSessions: sessions.map(\.id))
            self.sessions = sessions
            self.boats = Dictionary(grouping: boats, by: \.sessionId)
            savedBoats = saved
            names = Dictionary(members.map { ($0.id, $0.displayName) }, uniquingKeysWith: { first, _ in first })
            var predictions: [UUID: Double] = [:]
            for rower in roster?.rowers ?? [] {
                if let seconds = rower.prediction?.predictedTotalTimeSeconds { predictions[rower.id] = seconds }
            }
            self.predictions = predictions
            unseated = try await unseatedPeople(next: sessions.first, members: members)
            errorMessage = nil
        } catch {
            errorMessage = "Couldn’t load boats. \(error.localizedDescription)"
        }
        hasLoaded = true
    }

    /// Swipe left on a session's boat: it comes out of the session. True when gone.
    func deleteBoat(_ boat: SessionBoat) async -> Bool {
        do {
            try await BoatService.deleteBoat(boat.id)
            boats[boat.sessionId]?.removeAll { $0.id == boat.id }
            NotificationCenter.default.post(name: .boatsChanged, object: nil)
            return true
        } catch {
            errorMessage = "Couldn’t delete the boat. \(error.localizedDescription)"
            return false
        }
    }

    /// Swipe left on a saved boat: it comes out of Saved boats; sessions keep their boats.
    func deleteSavedBoat(_ id: UUID) async -> Bool {
        do {
            try await BoatService.deleteSavedBoat(id)
            savedBoats.removeAll { $0.id == id }
            NotificationCenter.default.post(name: .boatsChanged, object: nil)
            return true
        } catch {
            errorMessage = "Couldn’t delete the boat. \(error.localizedDescription)"
            return false
        }
    }

    private func unseatedPeople(next: WaterSession?, members: [ClubMember]) async throws -> (WaterSession, [ClubMember])? {
        guard let next, let availability = try await BoatService.availability(of: next) else { return nil }
        let seated = Set((boats[next.id] ?? []).flatMap { $0.seats.map(\.userId) })
        let people = members.filter { availability.available.contains($0.id) && !seated.contains($0.id) }
        return people.isEmpty ? nil : (next, people)
    }
}
