//
//  TestLeaderboardTableHeader.swift
//  Rowing Pals
//

import SwiftUI

/// The column names over the wide test board, in the same columns as its rows.
struct TestLeaderboardTableHeader: View {
    let timeLabel: String
    let splitLabel: String

    var body: some View {
        HStack(spacing: Tokens.Wide.boardColumnGap) {
            Text("#")
                .frame(width: Tokens.Wide.boardRankWidth, alignment: .leading)
            Text("Rower")
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(timeLabel)
                .frame(width: Tokens.Wide.boardTimeWidth, alignment: .trailing)
            Text(splitLabel)
                .frame(width: Tokens.Wide.boardSplitWidth, alignment: .trailing)
            Text("Rate")
                .frame(width: Tokens.Wide.boardRateWidth, alignment: .trailing)
            Text("Date")
                .frame(width: Tokens.Wide.boardDateWidth, alignment: .trailing)
        }
        .textStyle(Typography.cardOverline)
        .foregroundStyle(Tokens.Ink.secondary)
        .lineLimit(1)
        .padding(.horizontal, Tokens.Grouped.rowPadding)
        .padding(.vertical, Tokens.Spacing.tight)
        .accessibilityHidden(true)
    }
}
