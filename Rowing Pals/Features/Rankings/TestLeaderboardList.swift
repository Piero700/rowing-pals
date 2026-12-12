//
//  TestLeaderboardList.swift
//  Rowing Pals
//

import SwiftUI

/// A test board's rows (screen 6B): place, picture, name with its level / ENTERED / PB tags, club
/// and date, then the result and its split; the podium tinted. Or, with no rows, why not. The
/// phone's board and the wide screen's board both show this.
struct TestLeaderboardList: View {
    let viewModel: TestLeaderboardViewModel
    /// `row.splitValue` is already formatted per this preference; it only decides whether the
    /// "/500m" suffix applies (never shown for watts).
    @AppStorage(PaceDisplay.storageKey) private var paceDisplay: PaceDisplay = .split

    var body: some View {
        if viewModel.rows.isEmpty {
            emptyState
        } else {
            GroupedSection {
                ForEach(Array(viewModel.rows.enumerated()), id: \.element.id) { index, row in
                    if index > 0 { GroupedDivider() }
                    rowView(row)
                }
            }
        }
    }

    @ViewBuilder
    private var emptyState: some View {
        VStack(spacing: 6) {
            if let errorMessage = viewModel.errorMessage {
                Text("Couldn't load this leaderboard")
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                Text(errorMessage)
                    .textStyle(Typography.bodySecondary)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .multilineTextAlignment(.center)
            } else {
                Text("Nobody's set this test yet")
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                Text("Post a \(viewModel.test.label) main piece to be the first.")
                    .textStyle(Typography.bodySecondary)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 40)
        .frame(maxWidth: .infinity)
    }

    private func rowView(_ row: TestLeaderboardViewModel.Row) -> some View {
        let isPodium = row.rank <= 3
        return HStack(spacing: Tokens.Spacing.loose) {
            Text("\(row.rank)")
                .font(.system(size: 20, weight: .semibold))
                .tabularNumerals()
                .foregroundStyle(isPodium ? Tokens.Accent.records : Tokens.Ink.secondary)
                .frame(width: 24)
            AvatarPlaceholder(diameter: 40, streakDays: row.streakDays, name: row.name, userId: row.id)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(row.name)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                        .lineLimit(1)
                    if viewModel.filters.level == nil {
                        Text(row.category.rawValue.uppercased())
                            .textStyle(Typography.tag)
                            .foregroundStyle(Tokens.Ink.secondary)
                            .padding(.horizontal, 4)
                            .padding(.vertical, 2)
                            .background {
                                RoundedRectangle(cornerRadius: 5, style: .continuous)
                                    .fill(Tokens.Ink.primary.opacity(0.1))
                            }
                    }
                    if row.isEntered {
                        // Typed in on "Your bests", not photographed (user, 2026-12-11).
                        Text("ENTERED")
                            .textStyle(Typography.tag)
                            .foregroundStyle(Tokens.Ink.secondary)
                            .padding(.horizontal, 4)
                            .padding(.vertical, 2)
                            .background {
                                RoundedRectangle(cornerRadius: 5, style: .continuous)
                                    .fill(Tokens.Ink.primary.opacity(0.1))
                            }
                            .accessibilityLabel("Entered, not photographed")
                    }
                    if row.isRecentPB {
                        Text("PB")
                            .textStyle(Typography.tag)
                            .foregroundStyle(Tokens.Base.dark)
                            .padding(.horizontal, 4)
                            .padding(.vertical, 2)
                            .background {
                                RoundedRectangle(cornerRadius: 5, style: .continuous)
                                    .fill(Tokens.Accent.records)
                            }
                    }
                }
                HStack(spacing: Tokens.Spacing.verifiedGap) {
                    ClubNameLabel(name: row.club ?? "No club", isVerified: row.club != nil && row.clubIsVerified,
                                  badgeSize: Tokens.Icon.badge)
                    Text("· \(row.dateLabel)")
                }
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                    .lineLimit(1)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 1) {
                Text(row.primaryValue)
                    .font(.system(size: 18, weight: .semibold))
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.primary)
                Text(paceDisplay == .split ? "\(row.splitValue) /500m" : row.splitValue)
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
        .padding(.horizontal, Tokens.Grouped.rowPadding)
        .padding(.vertical, Tokens.Spacing.tight)
        .background(isPodium ? Tokens.Accent.records.opacity(0.07) : Color.clear)
    }
}
