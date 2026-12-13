//
//  CoachMonthKey.swift
//  Rowing Pals
//

import SwiftUI

/// The key under the coach's month (2026-12-13, as the rower's in decision 115): what the dots mean,
/// and that a chip's tick and number is how many said Available.
struct CoachMonthKey: View {
    var body: some View {
        WrapLayout(spacing: Tokens.Spacing.loose) {
            dot(Tokens.Accent.brand, "Session")
            dot(Tokens.Accent.rank, "Race")
            HStack(spacing: 3) {
                RPIconView(icon: .check, size: Tokens.RowerMonth.chipIcon, weight: 2.6)
                    .foregroundStyle(Tokens.Accent.success)
                Text("Available")
            }
        }
        .textStyle(Typography.statLabel)
        .foregroundStyle(Tokens.Ink.secondary)
        .frame(maxWidth: .infinity)
        .accessibilityHidden(true)
    }

    private func dot(_ color: Color, _ text: String) -> some View {
        HStack(spacing: 4) {
            Circle().fill(color).frame(width: Tokens.RowerMonth.keyDot, height: Tokens.RowerMonth.keyDot)
            Text(text)
        }
    }
}
