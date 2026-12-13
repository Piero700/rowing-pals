//
//  RowerWeekRow.swift
//  Rowing Pals
//

import SwiftUI

/// One week of the month (decision 115; the coach's phone Calendar too): closed, the day numbers with
/// their dots; open, a raised strip whose days show their sessions as chips. Tapping a day opens its week.
struct RowerWeekRow<Model: MonthWithWeekOpen>: View {
    let days: [Date]
    let isOpen: Bool
    let viewModel: Model
    let onSelect: (Date) -> Void

    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: Tokens.RowerMonth.weekRadius, style: .continuous) }

    var body: some View {
        let calendar = viewModel.calendar
        let today = viewModel.today
        HStack(spacing: 0) {
            ForEach(days, id: \.self) { day in
                RowerDayColumn(
                    number: "\(calendar.component(.day, from: day))",
                    isInMonth: viewModel.isInMonth(day),
                    isToday: calendar.isDate(day, inSameDayAs: today),
                    isSelected: isOpen && calendar.isDate(day, inSameDayAs: viewModel.selectedDay),
                    isPast: day < today,
                    isOpen: isOpen,
                    chips: viewModel.chips(on: day),
                    accessibilityText: accessibilityText(day, count: viewModel.count(on: day)),
                    onTap: { onSelect(day) }
                )
            }
        }
        .frame(height: isOpen ? nil : Tokens.RowerMonth.weekHeight, alignment: .top)
        .padding(.bottom, isOpen ? Tokens.RowerMonth.openWeekFoot : 0)
        .background(shape.fill(isOpen ? Tokens.Base.ground : Color.clear))
        .overlay { shape.strokeBorder(isOpen ? Tokens.Surface.cardEdge : Color.clear, lineWidth: Tokens.Grouped.hairline) }
        .clipShape(shape)
        .accessibilityElement(children: .contain)
    }

    /// "Thursday 3 December, today, 2 sessions, opens this week".
    private func accessibilityText(_ day: Date, count: Int) -> String {
        let calendar = viewModel.calendar
        let name = day.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Locale(identifier: "en_GB")))
        let today = calendar.isDate(day, inSameDayAs: viewModel.today) ? ", today" : ""
        let what = count == 0 ? "nothing on" : count == 1 ? "1 session" : "\(count) sessions"
        return "\(name)\(today), \(what)\(isOpen ? "" : ", opens this week")"
    }
}
