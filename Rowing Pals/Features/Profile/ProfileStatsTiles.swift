//
//  ProfileStatsTiles.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's figures as tiles, two across (decision 118): the same four numbers as
/// `ProfileStatsCard`, each in a card of its own, in the narrow left column.
struct ProfileStatsTiles: View {
    let stats: [ProfileStatsCard.Stat]
    /// The tiles share the height they are given, instead of being as tall as their text.
    var fillsHeight = false

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)

    var body: some View {
        let rows = stride(from: 0, to: stats.count, by: Tokens.Wide.profileStatColumns).map {
            Array(stats.indices[$0..<min($0 + Tokens.Wide.profileStatColumns, stats.count)])
        }
        VStack(spacing: Tokens.Spacing.tight) {
            ForEach(rows.indices, id: \.self) { row in
                HStack(spacing: Tokens.Spacing.tight) {
                    ForEach(rows[row], id: \.self) { tile($0) }
                }
            }
        }
    }

    private func tile(_ index: Int) -> some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
            if fillsHeight { Spacer(minLength: 0) }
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
            if fillsHeight { Spacer(minLength: 0) }
        }
        .padding(Tokens.Spacing.loose)
        .frame(maxWidth: .infinity, maxHeight: fillsHeight ? .infinity : nil, alignment: .leading)
        .background(Self.shape.fill(Tokens.Surface.card))
        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
        .accessibilityElement(children: .combine)
    }
}
