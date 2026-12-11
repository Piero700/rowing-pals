//
//  MetresLeaderboardTableHeader.swift
//  Rowing Pals
//

import SwiftUI

/// The column names over the wide Volume board, in the same columns as its rows.
struct MetresLeaderboardTableHeader: View {
    /// "week", "month" or "year": the period the metres are for.
    let periodLabel: String

    var body: some View {
        HStack(spacing: Tokens.Wide.boardColumnGap) {
            Text("#")
                .frame(width: Tokens.Wide.volumeRankWidth, alignment: .leading)
            Text("Rower")
                .frame(maxWidth: .infinity, alignment: .leading)
            Text("Level")
                .frame(width: Tokens.Wide.volumeLevelWidth, alignment: .leading)
            Text("Streak")
                .frame(width: Tokens.Wide.volumeStreakWidth, alignment: .trailing)
            Text("Behind")
                .frame(width: Tokens.Wide.volumeGapWidth, alignment: .trailing)
            Text("This \(periodLabel)")
                .frame(width: Tokens.Wide.volumeMetresWidth, alignment: .trailing)
        }
        .textStyle(Typography.cardOverline)
        .foregroundStyle(Tokens.Ink.secondary)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .padding(.horizontal, Tokens.Grouped.rowPadding)
        .padding(.vertical, Tokens.Spacing.tight)
        .accessibilityHidden(true)
    }
}
