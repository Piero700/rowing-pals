//
//  PracticeFold.swift
//  Rowing Pals
//

import Foundation

/// Which water sessions and workouts are drawn inside a practice rather than as items of their own
/// (decision 123). A water session planned from an open practice belongs to it; with no practice,
/// or a cancelled one, it stands on its own so it never disappears. Nothing in the database changes.
nonisolated enum PracticeFold {
    /// The open practice `session` was planned for, if it's among `practices`.
    static func owner(of session: WaterSession, in practices: [Practice]) -> Practice? {
        guard let practiceId = session.practiceId else { return nil }
        return practices.first { $0.id == practiceId && !$0.cancelled }
    }

    /// The sessions that belong to no open practice in `practices`.
    static func standalone(_ sessions: [WaterSession], practices: [Practice]) -> [WaterSession] {
        sessions.filter { owner(of: $0, in: practices) == nil }
    }

    /// The water sessions planned for `practice`, by start time; none for a cancelled practice.
    static func sessions(in practice: Practice, from sessions: [WaterSession]) -> [WaterSession] {
        guard !practice.cancelled else { return [] }
        return sessions.filter { $0.practiceId == practice.id }.sorted { $0.startsAt < $1.startsAt }
    }

    /// Workouts whose set time falls in `[startsAt, endsAt)` of `practice`.
    static func workoutsInside(_ practice: Practice, from workouts: [CoachWorkout], calendar: Calendar) -> [CoachWorkout] {
        workouts.filter { workout in
            guard let start = WorkoutRules.startDate(workout, calendar: calendar) else { return false }
            return start >= practice.startsAt && start < practice.endsAt
        }
    }
}
