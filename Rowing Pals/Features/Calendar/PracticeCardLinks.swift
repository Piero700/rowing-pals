//
//  PracticeCardLinks.swift
//  Rowing Pals
//

import SwiftUI

/// The boats and land sessions planned inside a practice, as rows in its card (decision 123), so
/// planning boats never adds a second item to the Calendar.
struct PracticeCardLinks: View {
    let practice: Practice
    let viewModel: CoachCalendarViewModel

    @Environment(\.navigate) private var navigate

    var body: some View {
        VStack(spacing: 0) {
            ForEach(viewModel.water(in: practice)) { session in
                PracticeCardLink(icon: .boat, title: "Boats", detail: viewModel.boatsLine(for: session)) {
                    navigate(.waterSession(session.id))
                }
            }
            ForEach(viewModel.workouts(in: practice)) { workout in
                PracticeCardLink(icon: .stopwatch, title: "Land session · \(workout.title)",
                                 detail: workoutDetail(workout)) {
                    navigate(.workoutResults(workout.id))
                }
            }
        }
    }

    private func workoutDetail(_ workout: CoachWorkout) -> String {
        let start = WorkoutRules.startDate(workout, calendar: viewModel.calendar).map { CalendarRules.time($0, calendar: viewModel.calendar) }
        return [start, workout.zone ?? "Erg workout"].compactMap { $0 }.joined(separator: " · ")
    }
}
