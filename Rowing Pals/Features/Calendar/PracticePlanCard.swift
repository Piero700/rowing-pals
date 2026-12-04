//
//  PracticePlanCard.swift
//  Rowing Pals
//

import SwiftUI

/// A weights or mixed session's plan on the rower's practice screen (decision 116): "Plan", or
/// "3 rounds of" for a circuit, then each item in order — its title on the left, its sets × reps
/// and load (or the erg piece) on the right, and the coach's note under it.
struct PracticePlanCard: View {
    let practice: Practice

    var body: some View {
        GroupedSection(header: PlanRules.heading(practice)) {
            ForEach(Array(practice.plan.enumerated()), id: \.offset) { index, item in
                if index > 0 { GroupedDivider() }
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: Tokens.Spacing.tight) {
                        Text(PlanRules.title(item))
                            .foregroundStyle(Tokens.Ink.primary)
                        Spacer(minLength: Tokens.Spacing.tight)
                        Text(PlanRules.detail(item))
                            .tabularNumerals()
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                    .textStyle(Typography.detail)
                    if let note = PlanRules.note(item) {
                        Text(note)
                            .textStyle(Typography.statLabel)
                            .foregroundStyle(Tokens.Ink.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.horizontal, Tokens.Grouped.rowPadding)
                .padding(.vertical, Tokens.Spacing.tight)
                .frame(minHeight: Tokens.Grouped.rowHeight)
            }
        }
    }
}
