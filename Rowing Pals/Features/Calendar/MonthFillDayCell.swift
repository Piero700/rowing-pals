//
//  MonthFillDayCell.swift
//  Rowing Pals
//

import SwiftUI

/// One day of the wide month (decision 118): the phone's day, bigger — its number with today
/// ringed, the chosen day filled and past days quieter, then up to two dots for its practices or a
/// flag for a race or event — centred in a cell that fills its share of the month.
struct MonthFillDayCell: View {
    let day: Date
    let dots: Int
    let hasEvent: Bool
    let isSelected: Bool
    let calendar: Calendar
    let onSelect: () -> Void

    private var isToday: Bool { calendar.isDateInToday(day) }
    private var isPast: Bool { day < calendar.startOfDay(for: Date()) }

    var body: some View {
        Button(action: onSelect) {
            VStack(spacing: Tokens.Wide.calendarMarkerGap) {
                number
                HStack(spacing: Tokens.Wide.calendarMarkerGap) {
                    if hasEvent {
                        RPIconView(icon: .flag, size: Tokens.Wide.calendarFlag, weight: Tokens.Wide.calendarFlagWeight)
                            .foregroundStyle(Tokens.Ink.primary)
                    } else {
                        ForEach(0..<dots, id: \.self) { _ in
                            Circle().fill(Tokens.Ink.secondary).frame(width: Tokens.Wide.calendarDot, height: Tokens.Wide.calendarDot)
                        }
                    }
                }
                .frame(height: Tokens.Wide.calendarFlag)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel(CalendarRules.dayLabel(day, calendar: calendar))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var number: some View {
        Text("\(calendar.component(.day, from: day))")
            .textStyle(isSelected || isToday ? Tokens.Wide.calendarDayFontStrong : Tokens.Wide.calendarDayFont)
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
