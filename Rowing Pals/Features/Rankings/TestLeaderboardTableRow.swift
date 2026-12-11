//
//  TestLeaderboardTableRow.swift
//  Rowing Pals
//

import SwiftUI

/// One rower's line on the wide test board. #1 is in the rank colour, your own row is on the
/// soft brand tint, and an ENTERED best is marked under its time.
struct TestLeaderboardTableRow: View {
    let row: TestLeaderboardViewModel.Row
    let isViewer: Bool
    /// The board shows every level, so each rower's is marked.
    let showsLevel: Bool

    private var isFirst: Bool { row.rank == 1 }
    private var primary: Color { isFirst ? Tokens.Accent.rank : Tokens.Ink.primary }
    private var secondary: Color { isFirst ? Tokens.Accent.rank : Tokens.Ink.secondary }

    var body: some View {
        HStack(spacing: Tokens.Wide.boardColumnGap) {
            Text("\(row.rank)")
                .textStyle(Typography.rowTitle)
                .tabularNumerals()
                .foregroundStyle(secondary)
                .frame(width: Tokens.Wide.boardRankWidth, alignment: .leading)
            rower
                .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .trailing, spacing: Tokens.Spacing.line) {
                Text(row.primaryValue)
                    .textStyle(Typography.rowTitle)
                    .tabularNumerals()
                    .foregroundStyle(primary)
                if row.isEntered {
                    // Typed in on "Your bests", not photographed (user, 2026-12-11).
                    Text("ENTERED")
                        .textStyle(Typography.tag)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
            }
            .frame(width: Tokens.Wide.boardTimeWidth, alignment: .trailing)
            figure(row.splitValue, width: Tokens.Wide.boardSplitWidth)
            figure(row.rateValue, width: Tokens.Wide.boardRateWidth)
            figure(row.dateLabel, width: Tokens.Wide.boardDateWidth)
        }
        .lineLimit(1)
        .padding(.horizontal, Tokens.Grouped.rowPadding)
        .padding(.vertical, Tokens.Spacing.tight)
        .frame(minHeight: Tokens.Grouped.rowHeight)
        .background(isViewer ? Tokens.Accent.brandSoft : Color.clear)
        .accessibilityElement(children: .combine)
    }

    private func figure(_ text: String, width: CGFloat) -> some View {
        Text(text)
            .textStyle(Typography.detail)
            .tabularNumerals()
            .foregroundStyle(secondary)
            .frame(width: width, alignment: .trailing)
    }

    private var rower: some View {
        HStack(spacing: Tokens.Spacing.tight) {
            AvatarPlaceholder(diameter: Tokens.Wide.boardAvatar, streakDays: row.streakDays, name: row.name, userId: row.id)
            VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                HStack(spacing: Tokens.Spacing.chip) {
                    Text(isViewer ? "\(row.name) (you)" : row.name)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(primary)
                        .lineLimit(2)
                    if row.isRecentPB {
                        Text("PB")
                            .textStyle(Typography.tag)
                            .foregroundStyle(Tokens.Base.dark)
                            .padding(.horizontal, Tokens.Spacing.caption)
                            .background {
                                RoundedRectangle(cornerRadius: Tokens.Radius.select / 2, style: .continuous)
                                    .fill(Tokens.Accent.records)
                            }
                    }
                }
                HStack(spacing: Tokens.Spacing.verifiedGap) {
                    ClubNameLabel(name: row.club ?? "No club", isVerified: row.club != nil && row.clubIsVerified,
                                  badgeSize: Tokens.Icon.badge)
                    if showsLevel {
                        Text("· \(row.category.rawValue.capitalized)")
                    }
                }
                .textStyle(Typography.statLabel)
                .foregroundStyle(Tokens.Ink.secondary)
            }
        }
    }
}
