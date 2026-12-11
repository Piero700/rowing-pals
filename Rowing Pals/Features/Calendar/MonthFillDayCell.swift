//
//  MonthFillDayCell.swift
//  Rowing Pals
//

import SwiftUI

/// One day of the wide month (decision 118): its number — today ringed, the chosen day filled in
/// brand blue — and the sessions on it by name, as many as the cell's height allows, then "+N".
struct MonthFillDayCell: View {
    let day: Date
    let chips: [DayChip]
    let height: CGFloat
    let width: CGFloat
    let isSelected: Bool
    let calendar: Calendar
    let onSelect: () -> Void

    private var isToday: Bool { calendar.isDateInToday(day) }
    private var isPast: Bool { day < calendar.startOfDay(for: Date()) }

    /// Lines for chips: what is left under the number, in chip heights with their gaps.
    private var lines: Int {
        let free = height - 2 * Tokens.Wide.calendarCellInset - Tokens.Wide.calendarDayNumber
        let line = Tokens.Wide.calendarChipHeight + Tokens.Wide.calendarChipGap
        return max(Int((free / line).rounded(.down)), 0)
    }

    /// How many characters a chip's line holds in this column.
    private var charsPerLine: Int {
        let room = width - 2 * (Tokens.Wide.calendarCellInset + Tokens.Wide.calendarChipInset)
        return max(Int(room / Tokens.Wide.calendarChipCharWidth), 1)
    }

    var body: some View {
        let visible = DayChipRules.visible(chips, lines: lines, charsPerLine: charsPerLine)
        Button(action: onSelect) {
            VStack(alignment: .leading, spacing: Tokens.Wide.calendarChipGap) {
                number
                ForEach(Array(visible.shown.enumerated()), id: \.offset) { _, chip in
                    DayChipView(chip: chip, lines: DayChipRules.lines(for: chip, charsPerLine: charsPerLine))
                }
                if visible.more > 0 {
                    Text("+\(visible.more)")
                        .textStyle(Tokens.Wide.calendarChipFont)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                        .padding(.horizontal, Tokens.Wide.calendarChipInset)
                        .frame(height: Tokens.Wide.calendarChipHeight)
                }
                Spacer(minLength: 0)
            }
            .padding(Tokens.Wide.calendarCellInset)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(isSelected ? Tokens.Accent.brandSoft : Color.clear)
            .overlay { Rectangle().strokeBorder(Tokens.Surface.line, lineWidth: Tokens.Grouped.hairline) }
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .frame(height: height)
        .accessibilityLabel(([CalendarRules.dayLabel(day, calendar: calendar)] + chips.map(\.text)).joined(separator: ", "))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var number: some View {
        Text("\(calendar.component(.day, from: day))")
            .textStyle(isSelected || isToday ? Typography.fieldLabel : Typography.statLabel)
            .tabularNumerals()
            .foregroundStyle(isSelected ? Tokens.Ink.onBrand : isToday ? Tokens.Accent.brand : isPast ? Tokens.Ink.secondary : Tokens.Ink.primary)
            .frame(width: Tokens.Wide.calendarDayNumber, height: Tokens.Wide.calendarDayNumber)
            .background {
                if isSelected {
                    Circle().fill(Tokens.Accent.brand)
                } else if isToday {
                    Circle().strokeBorder(Tokens.Accent.brand, lineWidth: Tokens.Wide.calendarTodayRing)
                }
            }
    }
}
