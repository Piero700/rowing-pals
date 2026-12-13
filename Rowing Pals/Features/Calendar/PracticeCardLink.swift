//
//  PracticeCardLink.swift
//  Rowing Pals
//

import SwiftUI

/// A row inside a practice's card on the coach's Calendar for something planned in that practice
/// (decision 123): its boats or a land session, with a hairline above, an icon, a title, a detail
/// line and a chevron. Opens that thing; the practice card itself still opens the practice.
struct PracticeCardLink: View {
    let icon: RPIcon
    let title: String
    let detail: String
    let action: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            Rectangle()
                .fill(Tokens.Surface.line)
                .frame(height: Tokens.Grouped.hairline)
            Button(action: action) {
                HStack(spacing: Tokens.Spacing.tight) {
                    RPIconView(icon: icon, size: Tokens.Icon.small)
                        .foregroundStyle(Tokens.Accent.brand)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(title)
                            .textStyle(Typography.detail)
                            .foregroundStyle(Tokens.Ink.primary)
                            .multilineTextAlignment(.leading)
                        Text(detail)
                            .textStyle(Typography.statLabel)
                            .tabularNumerals()
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                    Spacer(minLength: 0)
                    RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                        .foregroundStyle(Tokens.Ink.faint)
                }
                .frame(minHeight: Tokens.Size.minTap)
                .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            .accessibilityElement(children: .combine)
        }
    }
}
