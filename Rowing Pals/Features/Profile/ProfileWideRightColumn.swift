//
//  ProfileWideRightColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's right column (decision 118): the pill, then the bests `Tokens.Wide.profileBestsColumns`
/// across with the recent posts filling the rest, every post, or the rest of the Overview. Another
/// rower's profile has their two bests and their club ranks instead (decision 22).
struct ProfileWideRightColumn: View {
    let viewModel: ProfileViewModel
    let isOtherRower: Bool
    @Binding var tab: ProfileWideTab
    let onOpenTest: (StandardTest) -> Void
    let onShowAllPBs: () -> Void
    let onExplain: (ProfileView.PredictedDistance) -> Void
    let onDelete: (UUID) -> Void

    var body: some View {
        if isOtherRower {
            ProfileWideOtherRower(viewModel: viewModel, onOpenTest: onOpenTest)
        } else if viewModel.isLocked {
            ProfilePrivateCard()
        } else {
            VStack(alignment: .leading, spacing: 0) {
                PillSegmentedControl(
                    options: ProfileWideTab.allCases.map(\.label),
                    selection: Binding(get: { tab.rawValue }, set: { tab = ProfileWideTab(rawValue: $0) ?? .bests })
                )
                switch tab {
                case .bests:
                    bests
                case .posts:
                    ProfilePostsGrid(viewModel: viewModel, columns: Tokens.Wide.profilePostsColumns,
                                     topInset: Tokens.Spacing.loose, onDelete: onDelete)
                case .more:
                    ProfileOverview(viewModel: viewModel, onOpenTest: onOpenTest, onShowAllPBs: onShowAllPBs,
                                    onExplain: onExplain, showsSummary: false)
                }
            }
        }
    }

    private var bests: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Four or five across, the last row's tiles sharing the whole row.
            let tiles = viewModel.pbTiles
            let rows = ProfileWideRules.bestsRows(count: tiles.count)
            // Five across, the full footnote would wrap.
            let footnote = (rows.first ?? 0) > Tokens.Wide.profileBestsColumns ? "PB history ›" : nil
            VStack(spacing: Tokens.Spacing.tight) {
                ForEach(rows.indices, id: \.self) { row in
                    let start = rows[..<row].reduce(0, +)
                    HStack(spacing: Tokens.Spacing.tight) {
                        ForEach(tiles[start..<(start + rows[row])]) { tile in
                            PBTileView(tile: tile, footnote: footnote) { onOpenTest(tile.test) }
                        }
                    }
                }
            }
            .padding(.top, Tokens.Spacing.loose)
            ProfileSectionHeader(text: "Recent posts") { EmptyView() }
            ProfileWideRecentPosts(viewModel: viewModel, onDelete: onDelete)
        }
        .frame(maxHeight: .infinity, alignment: .top)
    }
}
