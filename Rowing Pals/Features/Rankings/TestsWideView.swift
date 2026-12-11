//
//  TestsWideView.swift
//  Rowing Pals
//

import SwiftUI

/// Rankings → Test results on a wide window (decision 118): the tests on the left, each with the
/// rower's place, and the chosen test's leaderboard table on the right. Filters apply to both, so
/// changing the group changes every "You #N" as well as the table.
struct TestsWideView: View {
    @Bindable var viewModel: TestsViewModel
    /// The chosen test's key; nil shows the first. Kept by `RankingsView`, so it survives a fold.
    @Binding var selectedKey: String?
    var reselects = 0
    let onAddTest: () -> Void
    let deleteAction: (TestsViewModel.Tile) -> (() async throws -> Void)?

    private var shownTile: TestsViewModel.Tile? {
        viewModel.tiles.first { $0.test.key == selectedKey } ?? viewModel.tiles.first
    }

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            TestsWideListColumn(
                viewModel: viewModel,
                selectedKey: shownTile?.test.key,
                reselects: reselects,
                onSelect: { selectedKey = $0.test.key },
                onAddTest: onAddTest
            )
            .frame(width: Tokens.Wide.rankingsListWidth)
            if let tile = shownTile {
                TestsWideBoardColumn(
                    viewModel: viewModel,
                    tile: tile,
                    onDelete: deleteAction(tile),
                    onDeleted: { selectedKey = nil }
                )
            }
        }
        .background(Tokens.Base.ground)
        .ignoresSafeArea(edges: .bottom)
        .task { await viewModel.loadViewerRanks() }
    }
}
