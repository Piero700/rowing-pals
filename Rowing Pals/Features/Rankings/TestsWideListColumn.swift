//
//  TestsWideListColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Rankings screen's left column: the tests two across, each with "You #N", then "Your bests".
struct TestsWideListColumn: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    let viewModel: TestsViewModel
    let selectedKey: String?
    let reselects: Int
    let onSelect: (TestsViewModel.Tile) -> Void
    let onAddTest: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
                LazyVGrid(
                    columns: Array(repeating: GridItem(.flexible(), spacing: Tokens.Spacing.gap), count: Tokens.Wide.testTileColumns),
                    spacing: Tokens.Spacing.gap
                ) {
                    ForEach(viewModel.tiles) { tile in
                        TestWideTile(
                            label: tile.test.label,
                            rank: viewModel.viewerRanks[tile.test.key],
                            isSelected: tile.test.key == selectedKey
                        )
                        .asButton { onSelect(tile) }
                    }
                    if viewModel.clubTests.canManage {
                        TestWideAddTile().asButton(action: onAddTest)
                    }
                }
                TestYourBestsCard(tiles: viewModel.tiles, bests: viewModel.viewerBests)
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
            .padding(.leading, Tokens.Spacing.screen)
            .padding(.top, Tokens.Spacing.caption)
        }
        .scrollIndicators(.hidden)
        .scrollsToTopOnReselect(reselects) { ViewerContext.shared.invalidate(); await viewModel.loadOwnPBs() }
        .tracksFloatingBar()
        .refreshable { ViewerContext.shared.invalidate(); await viewModel.loadOwnPBs() }
    }
}
