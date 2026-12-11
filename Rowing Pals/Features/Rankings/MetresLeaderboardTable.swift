//
//  MetresLeaderboardTable.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Volume board (decision 118): the same rows as the compact board, with the columns the
/// width allows from what the board already loads: level, streak and how far each rower is behind
/// the leader, beside the period's metres.
struct MetresLeaderboardTable: View {
    let rows: [MetresLeaderboardViewModel.Row]
    let unit: DistanceUnit
    let periodLabel: String

    var body: some View {
        let leaderMetres = rows.first?.metres ?? 0
        GroupedSection {
            MetresLeaderboardTableHeader(periodLabel: periodLabel)
            ForEach(rows) { row in
                GroupedDivider()
                MetresLeaderboardTableRow(row: row, behindLeader: leaderMetres - row.metres, unit: unit)
            }
        }
    }
}
