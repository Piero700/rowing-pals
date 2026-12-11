//
//  ProfileStatsTiles.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's figures as tiles, two across (decision 118): the same four numbers as
/// `ProfileStatsCard`, each in a card of its own, in the narrow left column.
struct ProfileStatsTiles: View {
    let stats: [ProfileStatsCard.Stat]

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Tokens.Spacing.tight), count: Tokens.Wide.profileStatColumns),
                  spacing: Tokens.Spacing.tight) {
            ForEach(stats.indices, id: \.self) { index in
                VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                    Text(stats[index].value)
                        .textStyle(Typography.coachStatSmall)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Text(stats[index].label)
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .padding(Tokens.Spacing.loose)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Self.shape.fill(Tokens.Surface.card))
                .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
                .accessibilityElement(children: .combine)
            }
        }
    }
}
