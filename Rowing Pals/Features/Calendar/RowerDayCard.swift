//
//  RowerDayCard.swift
//  Rowing Pals
//

import SwiftUI

/// The day picked in the rower's month (decision 115): "Today · Thu 3 Dec" and how many things are
/// on, then its practices with Available · Can't, the workouts set for it, the water sessions and the
/// races and events with Can you race? — each opening its own screen.
struct RowerDayCard: View {
    let viewModel: RowerCalendarViewModel

    var body: some View {
        let day = viewModel.selectedDay
        let calendar = viewModel.calendar
        let sessions = viewModel.practices(on: day)
        let others = viewModel.otherWorkouts(on: day)
        let water = viewModel.water(on: day)
        let events = viewModel.events(on: day)
        let count = sessions.count + others.count + water.count + events.count
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            HStack(alignment: .firstTextBaseline, spacing: Tokens.Spacing.tight) {
                Text(title(day))
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Text(count == 0 ? "Nothing on" : count == 1 ? "1 session" : "\(count) sessions")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            .tabularNumerals()
            .padding(.horizontal, 4)

            if count == 0 {
                Text(day < viewModel.today ? "No session on this day" : "Rest day · nothing on")
                    .textStyle(Typography.bodySecondary)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .frame(maxWidth: .infinity, minHeight: Tokens.Grouped.rowHeight, alignment: .leading)
                    .padding(.horizontal, Tokens.Spacing.card)
                    .rowerCalendarCard()
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(sessions.enumerated()), id: \.element.id) { index, practice in
                        RowerSessionRow(practice: practice, isFirst: index == 0, viewModel: viewModel)
                    }
                    ForEach(Array(others.enumerated()), id: \.element.id) { index, workout in
                        RowerWorkoutRow(workout: workout, isFirst: sessions.count + index == 0, calendar: calendar)
                    }
                    ForEach(Array(water.enumerated()), id: \.element.id) { index, row in
                        RowerWaterRow(row: row, isFirst: sessions.count + others.count + index == 0, calendar: calendar)
                    }
                    ForEach(Array(events.enumerated()), id: \.element.id) { index, event in
                        VStack(alignment: .leading, spacing: 6) {
                            if sessions.count + others.count + water.count + index > 0 {
                                Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline)
                            }
                            RowerEventRow(event: event, viewModel: viewModel)
                        }
                        .padding(.top, Tokens.Spacing.loose)
                    }
                }
                .padding(.horizontal, Tokens.Spacing.card)
                .padding(.bottom, Tokens.Spacing.loose)
                .rowerCalendarCard()
            }
        }
    }

    /// "Today · Thu 3 Dec", "Tomorrow · Fri 4 Dec", "Sat 5 Dec".
    private func title(_ day: Date) -> String {
        let calendar = viewModel.calendar
        let label = CalendarRules.dayLabel(day, calendar: calendar)
        if calendar.isDate(day, inSameDayAs: viewModel.today) { return "Today · \(label)" }
        if let tomorrow = calendar.date(byAdding: .day, value: 1, to: viewModel.today),
           calendar.isDate(day, inSameDayAs: tomorrow) {
            return "Tomorrow · \(label)"
        }
        return label
    }
}
