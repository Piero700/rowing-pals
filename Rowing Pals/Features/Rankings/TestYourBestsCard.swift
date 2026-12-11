//
//  TestYourBestsCard.swift
//  Rowing Pals
//

import SwiftUI

/// "Your bests" under the wide list's tiles: each test the rower has a result on, and that result.
struct TestYourBestsCard: View {
    let tiles: [TestsViewModel.Tile]
    /// Formatted bests by test key.
    let bests: [String: String]

    var body: some View {
        let shown = tiles.filter { bests[$0.test.key] != nil }
        GroupedSection(header: "Your bests") {
            if shown.isEmpty {
                Text("No results yet")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .frame(maxWidth: .infinity, minHeight: Tokens.Grouped.rowHeight, alignment: .leading)
                    .padding(.horizontal, Tokens.Grouped.rowPadding)
            }
            ForEach(Array(shown.enumerated()), id: \.element.id) { index, tile in
                if index > 0 { GroupedDivider() }
                HStack(spacing: Tokens.Spacing.tight) {
                    Text(tile.test.label)
                        .textStyle(Typography.detail)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                    Spacer(minLength: Tokens.Spacing.tight)
                    Text(bests[tile.test.key] ?? "—")
                        .textStyle(Typography.rowTitle)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Accent.records)
                }
                .lineLimit(1)
                .frame(minHeight: Tokens.Grouped.rowHeight)
                .padding(.horizontal, Tokens.Grouped.rowPadding)
                .accessibilityElement(children: .combine)
            }
        }
    }
}
