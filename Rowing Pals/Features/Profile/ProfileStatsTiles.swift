//
//  ProfileStatsTiles.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's figures as tiles (decision 118): the same four numbers as `ProfileStatsCard`,
/// each in a card of its own, two across in the own profile's left column, or four across under
/// another rower's club ranks. Always as tall as their text.
struct ProfileStatsTiles: View {
    let stats: [ProfileStatsCard.Stat]
    /// How many tiles sit in a row.
    var columns = Tokens.Wide.profileStatColumns

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)

    var body: some View {
        let rows = stride(from: 0, to: stats.count, by: columns).map {
            Array(stats.indices[$0..<min($0 + columns, stats.count)])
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
