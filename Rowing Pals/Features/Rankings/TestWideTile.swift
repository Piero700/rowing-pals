//
//  TestWideTile.swift
//  Rowing Pals
//

import SwiftUI

/// A test on the wide Rankings screen's list: its name and where the rower stands on its board,
/// "You #4" in the records colour, or a quiet "—" when they are not on it. The chosen test has
/// a brand edge.
struct TestWideTile: View {
    let label: String
    /// The viewer's place on this test's board under the current filters.
    let rank: Int?
    let isSelected: Bool

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)
        return VStack(spacing: Tokens.Spacing.chip) {
            Text(label)
                .textStyle(Typography.coachStat)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.primary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            if let rank {
                Text("You #\(rank)")
                    .textStyle(Typography.pill)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Accent.records)
                    .lineLimit(1)
            } else {
                Text("—")
                    .textStyle(Typography.pill)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
        .padding(.horizontal, Tokens.Spacing.chip)
        .frame(maxWidth: .infinity, minHeight: Tokens.Size.testTile)
        .background { shape.fill(isSelected ? Tokens.Accent.brandSoft : Tokens.Ink.primary.opacity(0.08)) }
        .overlay {
            if isSelected { shape.strokeBorder(Tokens.Accent.brand, lineWidth: Tokens.Wide.selectedEdge) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(rank.map { "\(label), you are number \($0)" } ?? "\(label), you are not on this board")
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}
