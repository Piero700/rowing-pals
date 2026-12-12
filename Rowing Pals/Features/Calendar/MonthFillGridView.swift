//
//  MonthFillGridView.swift
//  Rowing Pals
//

import SwiftUI

/// The coach's month on a wide window (decision 118): the phone's month (`MonthGridView`) — arrows
/// either side of its name, the weekday letters, each day's number with its dots or flag — drawn
/// bigger, its weeks sharing out the whole height of the card. Tapping a day chooses it.
struct MonthFillGridView: View {
    let viewModel: CoachCalendarViewModel

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    var body: some View {
        let calendar = viewModel.calendar
        let days = viewModel.grid
        let rows = max(days.count / 7, 1)
        VStack(spacing: Tokens.Spacing.tight) {
            HStack {
                GlassIconButton(icon: .chevronLeft, accessibilityLabel: "Previous month") { viewModel.moveMonth(by: -1) }
                Spacer(minLength: 0)
                Text(CalendarRules.monthTitle(viewModel.month, calendar: calendar))
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                Spacer(minLength: 0)
                GlassIconButton(icon: .chevronRight, accessibilityLabel: "Next month") { viewModel.moveMonth(by: 1) }
            }
            HStack(spacing: 0) {
                ForEach(Array(CalendarRules.weekdayInitials(calendar: calendar).enumerated()), id: \.offset) { _, letter in
                    Text(letter)
                        .textStyle(Typography.fieldLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .frame(maxWidth: .infinity)
                }
            }
            VStack(spacing: 0) {
                ForEach(0..<rows, id: \.self) { row in
                    HStack(spacing: 0) {
                        ForEach(0..<7, id: \.self) { column in
                            cell(days[row * 7 + column], calendar: calendar)
                        }
                    }
                    .frame(maxHeight: .infinity)
                }
            }
        }
        .padding(.horizontal, Tokens.Spacing.tight)
        .padding(.vertical, Tokens.Spacing.loose)
        .background(Self.shape.fill(Tokens.Surface.card))
        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }

    @ViewBuilder
    private func cell(_ day: Date?, calendar: Calendar) -> some View {
        if let day {
            MonthFillDayCell(
                day: day,
                dots: viewModel.dotCount(on: day),
                hasEvent: !viewModel.events(on: day).isEmpty,
                isSelected: calendar.isDate(day, inSameDayAs: viewModel.selectedDay),
                calendar: calendar,
                onSelect: { viewModel.selectedDay = day }
            )
        } else {
            Color.clear.frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}
