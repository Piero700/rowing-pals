//
//  MonthFillGridView.swift
//  Rowing Pals
//

import SwiftUI

/// The coach's month on a wide window (decision 118): seven columns whose rows share out the
/// whole height of the card, each day naming its sessions. Tapping a day chooses it.
struct MonthFillGridView: View {
    let viewModel: CoachCalendarViewModel

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    var body: some View {
        let calendar = viewModel.calendar
        let days = viewModel.grid
        let rows = max(days.count / 7, 1)
        GeometryReader { proxy in
            let columnWidth = proxy.size.width / 7
            let rowHeight = max((proxy.size.height - Tokens.Wide.calendarWeekdayRow) / CGFloat(rows), 0)
            VStack(spacing: 0) {
                HStack(spacing: 0) {
                    ForEach(Array(CalendarRules.weekdayNames(calendar: calendar).enumerated()), id: \.offset) { _, name in
                        Text(name)
                            .textStyle(Typography.fieldLabel)
                            .foregroundStyle(Tokens.Ink.secondary)
                            .frame(maxWidth: .infinity)
                    }
                }
                .frame(height: Tokens.Wide.calendarWeekdayRow)
                ForEach(0..<rows, id: \.self) { row in
                    HStack(spacing: 0) {
                        ForEach(0..<7, id: \.self) { column in
                            cell(days[row * 7 + column], width: columnWidth, height: rowHeight, calendar: calendar)
                        }
                    }
                }
            }
        }
        .clipShape(Self.shape)
        .background(Self.shape.fill(Tokens.Surface.card))
        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }

    @ViewBuilder
    private func cell(_ day: Date?, width: CGFloat, height: CGFloat, calendar: Calendar) -> some View {
        if let day {
            MonthFillDayCell(
                day: day,
                chips: viewModel.chips(on: day),
                height: height,
                width: width,
                isSelected: calendar.isDate(day, inSameDayAs: viewModel.selectedDay),
                calendar: calendar,
                onSelect: { viewModel.selectedDay = day }
            )
        } else {
            Color.clear
                .frame(maxWidth: .infinity)
                .frame(height: height)
                .overlay { Rectangle().strokeBorder(Tokens.Surface.line, lineWidth: Tokens.Grouped.hairline) }
        }
    }
}
