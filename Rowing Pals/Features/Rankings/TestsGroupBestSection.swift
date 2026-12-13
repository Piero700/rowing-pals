//
//  TestsGroupBestSection.swift
//  Rowing Pals
//

import SwiftUI

/// "Best in your group" on Rankings → Test results (v4 `RankingsTests`). Side by side on the
/// phone; one above the other in the wide screen's narrow list.
struct TestsGroupBestSection: View {
    let viewModel: TestsViewModel
    /// True in the wide list, where two cards side by side would not fit.
    var isStacked = false
    /// Opens that test's board.
    let onSelect: (String) -> Void

    /// v4 `RankingsTests`: a header with the group, then a gold card per test — the group's
    /// best, who holds it, and how you stand. Tapping opens that test's board.
    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            HStack(alignment: .firstTextBaseline) {
                Text("Best in your group")
                    .textStyle(Typography.overline)
                    .foregroundStyle(Tokens.Ink.secondary)
                Spacer()
                if let caption = viewModel.groupCaption {
                    Text(caption)
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
            }
            .padding(.horizontal, 2)
            cards {
                if viewModel.groupBests.isEmpty {
                    // Same size as the real cards while their numbers load.
                    ForEach(TestsViewModel.groupBestKeys, id: \.self) { _ in
                        groupBestPlaceholder
                    }
                } else {
                    ForEach(viewModel.groupBests) { best in
                        groupBestCard(best)
                            .asButton { onSelect(best.test.key) }
                            .accessibilityLabel(groupBestAccessibility(best))
                    }
                }
            }
        }
        .padding(.top, Tokens.Spacing.tight)
    }

    private func groupBestCard(_ best: GroupBest) -> some View {
        let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)
        return VStack(alignment: .leading, spacing: Tokens.Spacing.gap) {
            HStack {
                Text("\(best.test.label) · Best")
                    .textStyle(Typography.label)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Accent.rank)
                Spacer()
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Accent.rank)
            }
            HStack(spacing: Tokens.Spacing.tight) {
                if let leader = best.leader {
                    AvatarPlaceholder(diameter: Tokens.Size.commentAvatar, name: leader.name, userId: leader.userId)
                    Text(best.leaderIsViewer ? "You" : leader.name)
                        .textStyle(Typography.name)
                        .foregroundStyle(Tokens.Ink.primary)
                        // Stacked, the card is wider than the phone's: a long name takes a second line.
                        .lineLimit(isStacked ? 2 : 1)
                        .minimumScaleFactor(isStacked ? Tokens.Wide.groupBestNameMinScale : 1)
                } else {
                    Text("No one yet")
                        .textStyle(Typography.name)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
            }
            Spacer(minLength: 0)
            VStack(alignment: .leading, spacing: 2) {
                Text(best.leader?.timeMs.formattedDurationMs ?? "—")
                    .textStyle(Typography.groupBestValue)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.primary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Text(best.standing)
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                    .lineLimit(2)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: Tokens.Size.groupBestCard, alignment: .topLeading)
        .background { shape.fill(Tokens.Accent.rankSoft) }
        .overlay { shape.strokeBorder(Tokens.Accent.rank.opacity(0.35), lineWidth: 1) }
    }

    private var groupBestPlaceholder: some View {
        RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)
            .fill(Tokens.Accent.rankSoft)
            .frame(maxWidth: .infinity, minHeight: Tokens.Size.groupBestCard)
            .accessibilityHidden(true)
    }

    private func groupBestAccessibility(_ best: GroupBest) -> String {
        guard let leader = best.leader else { return "\(best.test.label): \(best.standing)" }
        return "\(best.test.label) best in your group: \(best.leaderIsViewer ? "you" : leader.name), \(leader.timeMs.formattedDurationMs). \(best.standing). Open the board"
    }

    @ViewBuilder
    private func cards(@ViewBuilder _ content: () -> some View) -> some View {
        if isStacked {
            VStack(spacing: Tokens.Spacing.gap) { content() }
        } else {
            HStack(spacing: Tokens.Spacing.gap) { content() }
        }
    }
}
