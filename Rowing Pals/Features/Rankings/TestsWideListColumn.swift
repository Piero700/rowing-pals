//
//  TestsWideListColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Rankings screen's left column: the phone's Test results list — Best in your group,
/// then Your results, the tests with your bests — in the narrow column, the open test edged.
struct TestsWideListColumn: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    let viewModel: TestsViewModel
    var mode: Binding<RankingsMode>?
    let selectedKey: String?
    let reselects: Int
    let onSelect: (String) -> Void
    let onAddTest: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                // The phone's place for the mode control: first, above the tests.
                if let mode { RankingsHeader(mode: mode) }
                if viewModel.groupCaption != nil {
                    TestsGroupBestSection(viewModel: viewModel, isStacked: true, onSelect: onSelect)
                    Text("Your results")
                        .textStyle(Typography.overline)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .padding(.horizontal, 2)
                        .padding(.bottom, -8)
                }
                LazyVGrid(
                    columns: Array(repeating: GridItem(.flexible(), spacing: Tokens.Spacing.gap), count: Tokens.Wide.testTileColumns),
                    spacing: Tokens.Spacing.gap
                ) {
                    ForEach(viewModel.tiles) { tile in
                        TestDistanceTile(tile: tile, isSelected: tile.test.key == selectedKey)
                            .asButton { onSelect(tile.test.key) }
                    }
                    // Club admins and up add their club's own tests (decision 28).
                    if viewModel.clubTests.canManage {
                        TestAddTile()
                            .asButton(action: onAddTest)
                            .accessibilityLabel("Add a club test")
                    }
                }
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
            .padding(.leading, Tokens.Spacing.screen)
            .padding(.top, Tokens.Spacing.caption)
        }
        .scrollIndicators(.hidden)
        .scrollsToTopOnReselect(reselects) { ViewerContext.shared.invalidate(); await viewModel.loadOwnPBs() }
        .tracksFloatingBar()
        .pullToRefresh { ViewerContext.shared.invalidate(); await viewModel.loadOwnPBs() }
    }
}
