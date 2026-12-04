//
//  RowerMonthKey.swift
//  Rowing Pals
//

import SwiftUI

/// The key under the rower's month (decision 115): what the dots and marks mean.
struct RowerMonthKey: View {
    var body: some View {
        WrapLayout(spacing: Tokens.Spacing.loose) {
            dot(Tokens.Accent.brand, "Session")
            dot(Tokens.Accent.rank, "Race")
            mark(.check, Tokens.Accent.success, "Available")
            mark(.close, Tokens.System.error, "Can’t")
            HStack(spacing: 4) {
                Circle()
                    .strokeBorder(Tokens.Ink.faint, lineWidth: Tokens.RowerMonth.openRingLine)
                    .frame(width: Tokens.RowerMonth.openRing, height: Tokens.RowerMonth.openRing)
                Text("Not answered")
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

    private func mark(_ icon: RPIcon, _ color: Color, _ text: String) -> some View {
        HStack(spacing: 3) {
            RPIconView(icon: icon, size: Tokens.RowerMonth.chipIcon, weight: 2.6)
                .foregroundStyle(color)
            Text(text)
        }
    }
}
