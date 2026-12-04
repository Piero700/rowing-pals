//
//  RowerDayColumn.swift
//  Rowing Pals
//

import SwiftUI

/// One day of a week in the rower's month (decision 114): its number — today ringed in brand, the
/// selected day filled — then, in the open week, up to three chips ("+1" for more, "Rest" when
/// nothing's on), or in a closed week up to three dots. Days of the months either side are faint.
struct RowerDayColumn: View {
    let number: String
    let isInMonth: Bool
    let isToday: Bool
    let isSelected: Bool
    let isPast: Bool
    let isOpen: Bool
    let chips: [RowerDayChipModel]
    let accessibilityText: String
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VStack(spacing: 0) {
                Text(number)
                    .textStyle(isToday || isSelected ? Typography.rowTitle : Typography.bodySecondary)
                    .tabularNumerals()
                    .foregroundStyle(numberColor)
                    .frame(width: Tokens.RowerMonth.dayNumber, height: Tokens.RowerMonth.dayNumber)
                    .background(Circle().fill(isSelected ? Tokens.Accent.brand : Color.clear))
                    .overlay {
                        Circle().strokeBorder(isToday && !isSelected ? Tokens.Accent.brand : Color.clear,
                                              lineWidth: Tokens.RowerMonth.todayRing)
                    }
                dots
                if isOpen {
                    openChips
                        .transition(.opacity.combined(with: .offset(y: -6)))
                }
            }
            .padding(.vertical, 4)
            .padding(.horizontal, 1)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .background(RoundedRectangle(cornerRadius: Tokens.RowerMonth.dayRadius, style: .continuous)
                .fill(isSelected ? Tokens.Surface.raised : Color.clear))
            .opacity(isInMonth ? 1 : Tokens.RowerMonth.otherMonthOpacity)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel(accessibilityText)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var numberColor: Color {
        if isSelected { return Tokens.Ink.onBrand }
        if isToday { return Tokens.Accent.brand }
        return isPast ? Tokens.Ink.faint : Tokens.Ink.primary
    }

    /// Up to three dots under the number in a closed week; kept (hidden) in the open one so the
    /// numbers don't move.
    private var dots: some View {
        HStack(spacing: Tokens.RowerMonth.dotGap) {
            ForEach(Array(chips.prefix(RowerCalendarRules.maxChips).enumerated()), id: \.offset) { _, chip in
                Circle()
                    .fill(chip.kind == .race ? Tokens.Accent.rank : Tokens.Accent.brand)
                    .frame(width: Tokens.RowerMonth.dot, height: Tokens.RowerMonth.dot)
                    .opacity(isPast ? Tokens.RowerMonth.pastDotOpacity : 1)
            }
        }
        .frame(height: Tokens.RowerMonth.dotRow)
        .opacity(isOpen ? 0 : 1)
    }

    private var openChips: some View {
        let visible = RowerCalendarRules.visible(chips)
        return VStack(spacing: Tokens.RowerMonth.chipGap) {
            ForEach(Array(visible.shown.enumerated()), id: \.offset) { _, chip in
                RowerDayChip(chip: chip, isPast: isPast)
            }
            if visible.overflow > 0 {
                note("+\(visible.overflow)")
            } else if chips.isEmpty && isInMonth {
                note("Rest")
                    .padding(.top, Tokens.Spacing.tight - Tokens.RowerMonth.chipGap)
            }
        }
        .padding(.horizontal, Tokens.RowerMonth.chipInset)
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .textStyle(Typography.dayNote)
            .tabularNumerals()
            .foregroundStyle(Tokens.Ink.faint)
    }
}
