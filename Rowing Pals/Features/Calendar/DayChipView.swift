//
//  DayChipView.swift
//  Rowing Pals
//

import SwiftUI

/// One named session inside a day of the wide month: a small raised chip, with the flag in front
/// of a race or event.
struct DayChipView: View {
    let chip: DayChip
    /// One or two lines (`DayChipRules.lines`).
    let lines: Int

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Wide.calendarChipRadius, style: .continuous)

    private var height: CGFloat {
        CGFloat(lines) * Tokens.Wide.calendarChipHeight + CGFloat(lines - 1) * Tokens.Wide.calendarChipGap
    }

    var body: some View {
        HStack(spacing: Tokens.Wide.calendarChipGap) {
            if chip.kind == .event {
                RPIconView(icon: .flag, size: Tokens.Schedule.flag, weight: Tokens.Wide.calendarFlagWeight)
            }
            Text(chip.text)
                .textStyle(Tokens.Wide.calendarChipFont)
                .tabularNumerals()
                .lineLimit(2)
                .multilineTextAlignment(.leading)
        }
        .foregroundStyle(Tokens.Ink.primary)
        .padding(.horizontal, Tokens.Wide.calendarChipInset)
        .frame(maxWidth: .infinity, minHeight: height, maxHeight: height, alignment: .leading)
        .background(Self.shape.fill(Tokens.Surface.raised))
    }
}
