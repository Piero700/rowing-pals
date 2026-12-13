//
//  RowerWorkoutRow.swift
//  Rowing Pals
//

import SwiftUI

/// A workout set on the selected day outside any practice (decision 68): its time and title, "From
/// your coach".
struct RowerWorkoutRow: View {
    let workout: CoachWorkout
    let isFirst: Bool
    let calendar: Calendar

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if !isFirst { Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline) }
            HStack(spacing: Tokens.Spacing.gap) {
                Text(WorkoutRules.startDate(workout, calendar: calendar).map { CalendarRules.time($0, calendar: calendar) } ?? "")
                    .textStyle(Typography.rowTitle)
                    .tabularNumerals()
                    .frame(width: Tokens.Schedule.timeColumn, alignment: .leading)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Workout: \(workout.title)")
                        .textStyle(Typography.rowTitle)
                    Text("From your coach")
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(Tokens.Ink.primary)
        }
        .padding(.top, Tokens.Spacing.loose)
    }
}
