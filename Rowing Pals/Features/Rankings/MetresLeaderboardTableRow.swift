//
//  MetresLeaderboardTableRow.swift
//  Rowing Pals
//

import SwiftUI

/// One rower's line on the wide Volume board. #1 is in the rank colour with the crown, your own
/// row is on the soft brand tint, and a tap opens the rower's profile as on the compact board.
struct MetresLeaderboardTableRow: View {
    let row: MetresLeaderboardViewModel.Row
    /// How many metres this rower is behind the leader; 0 for the leader.
    let behindLeader: Int
    let unit: DistanceUnit
    @Environment(\.navigate) private var navigate

    private var isFirst: Bool { row.rank == 1 }
    private var primary: Color { isFirst ? Tokens.Accent.rank : Tokens.Ink.primary }
    private var secondary: Color { isFirst ? Tokens.Accent.rank : Tokens.Ink.secondary }

    var body: some View {
        HStack(spacing: Tokens.Wide.boardColumnGap) {
            Text(isFirst ? "♛" : "\(row.rank)")
                .textStyle(Typography.rowTitle)
                .tabularNumerals()
                .foregroundStyle(secondary)
                .frame(width: Tokens.Wide.volumeRankWidth, alignment: .leading)
            rower
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(row.level.map { $0.rawValue.capitalized } ?? "—")
                .foregroundStyle(secondary)
                .frame(width: Tokens.Wide.volumeLevelWidth, alignment: .leading)
            Text(streakText)
                .tabularNumerals()
                .foregroundStyle(secondary)
                .frame(width: Tokens.Wide.volumeStreakWidth, alignment: .trailing)
            Text(behindLeader > 0 ? "−\(behindLeader.formattedDistance(unit: unit))" : "—")
                .tabularNumerals()
                .foregroundStyle(secondary)
                .frame(width: Tokens.Wide.volumeGapWidth, alignment: .trailing)
            Text(row.metres.formattedDistance(unit: unit))
                .textStyle(Typography.rowTitle)
                .tabularNumerals()
                .foregroundStyle(primary)
                .frame(width: Tokens.Wide.volumeMetresWidth, alignment: .trailing)
        }
        .textStyle(Typography.detail)
        .lineLimit(1)
        .padding(.horizontal, Tokens.Grouped.rowPadding)
        .padding(.vertical, Tokens.Spacing.tight)
        .frame(minHeight: Tokens.Grouped.rowHeight)
        .background(row.isCurrentUser ? Tokens.Accent.brandSoft : Color.clear)
        .contentShape(Rectangle())
        .asButton { navigate(.profile(row.userId)) }
        .accessibilityLabel("Rank \(row.rank), \(row.name), \(row.metres.formattedDistance(unit: unit))")
    }

    private var streakText: String {
        row.streakDays > 0 ? "\(row.streakDays) day\(row.streakDays == 1 ? "" : "s")" : "—"
    }

    private var rower: some View {
        HStack(spacing: Tokens.Spacing.tight) {
            AvatarPlaceholder(diameter: Tokens.Wide.boardAvatar, streakDays: row.streakDays, name: row.name, userId: row.userId)
            VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                Text(row.isCurrentUser ? "\(row.name) (you)" : row.name)
                    .textStyle(Typography.rowTitle)
                    .foregroundStyle(primary)
                    .lineLimit(2)
                ClubNameLabel(name: row.club ?? "No club", isVerified: row.club != nil && row.clubIsVerified,
                              badgeSize: Tokens.Icon.badge)
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
    }
}
