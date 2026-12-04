//
//  RowerMonthCard.swift
//  Rowing Pals
//

import SwiftUI

/// The rower's month with the week opened (decision 114; canvas RowerCalendar, idea 1): the month
/// and its arrows — Today when away from this week — the weekday letters in the club's order, the
/// weeks with one opened, and the key.
struct RowerMonthCard: View {
    let viewModel: RowerCalendarViewModel

    var body: some View {
        let calendar = viewModel.calendar
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: Tokens.Spacing.tight) {
                Text(CalendarRules.monthTitle(viewModel.month, calendar: calendar))
                    .textStyle(Typography.cardTitle)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.primary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityAddTraits(.isHeader)
                if viewModel.isAwayFromToday {
                    Button("Today") { withAnimation(.snappy) { viewModel.goToToday() } }
                        .buttonStyle(.rpText)
                }
                arrow(.chevronLeft, "Previous month", by: -1)
                arrow(.chevronRight, "Next month", by: 1)
            }
            .padding(.leading, Tokens.Spacing.tight)
            .frame(minHeight: Tokens.Size.minTap)

            HStack(spacing: 0) {
                ForEach(Array(CalendarRules.weekdayInitials(calendar: calendar).enumerated()), id: \.offset) { _, letter in
                    Text(letter)
                        .textStyle(Typography.fieldLabel)
                        .foregroundStyle(Tokens.Ink.faint)
                        .frame(maxWidth: .infinity)
                }
            }
            .padding(.vertical, 4)
            .accessibilityHidden(true)

            VStack(spacing: Tokens.RowerMonth.weekGap) {
                ForEach(viewModel.weeks, id: \.self) { week in
                    RowerWeekRow(days: week, isOpen: week.first == viewModel.openWeekStart, viewModel: viewModel) { day in
                        withAnimation(.snappy) { viewModel.select(day) }
                    }
                }
            }

            RowerMonthKey()
                .padding(.top, Tokens.Spacing.gap)
                .guidance()
        }
        .padding(Tokens.Spacing.tight)
        .rowerCalendarCard()
    }

    private func arrow(_ icon: RPIcon, _ label: String, by months: Int) -> some View {
        Button {
            withAnimation(.snappy) { viewModel.moveMonth(by: months) }
        } label: {
            RPIconView(icon: icon, size: Tokens.Icon.small)
                .foregroundStyle(Tokens.Accent.brand)
                .frame(width: Tokens.Size.compactSegment, height: Tokens.Size.compactSegment)
                .glassSurface(in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel(label)
    }
}
