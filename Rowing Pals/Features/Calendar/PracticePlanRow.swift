//
//  PracticePlanRow.swift
//  Rowing Pals
//

import SwiftUI

/// One item of a plan in the editor (decision 116): its title on the left, its sets × reps and load
/// (or the erg piece) on the right, and a chevron; tapping opens it.
struct PracticePlanRow: View {
    let entry: PlanEntry
    let onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: Tokens.Spacing.tight) {
                RPIconView(icon: icon, size: Tokens.Icon.small)
                    .foregroundStyle(Tokens.Ink.secondary)
                Text(PlanRules.title(entry.item))
                    .textStyle(Typography.detail)
                    .foregroundStyle(Tokens.Ink.primary)
                    .lineLimit(1)
                Spacer(minLength: Tokens.Spacing.tight)
                Text(PlanRules.detail(entry.item))
                    .textStyle(Typography.detail)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                    .lineLimit(1)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .foregroundStyle(Tokens.Ink.faint)
            }
            .padding(.horizontal, Tokens.Grouped.rowPadding)
            .padding(.vertical, Tokens.Spacing.tight)
            .frame(minHeight: Tokens.Grouped.rowHeight)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
    }

    private var icon: RPIcon {
        switch entry.item {
        case .exercise: .dumbbell
        case .erg: .stopwatch
        }
    }
}
