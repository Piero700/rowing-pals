//
//  TestsWideView.swift
//  Rowing Pals
//

import SwiftUI

/// Rankings → Test results on a wide window (decision 118): the phone's tests list on the left and
/// the chosen test's board, as the phone shows it, on the right.
struct TestsWideView: View {
    let viewModel: TestsViewModel
    /// Rankings' Volume / Test results / Challenges control, shown where the phone has it.
    var mode: Binding<RankingsMode>?
    /// The chosen test's key; nil shows the first. Kept by `RankingsView`, so it survives a fold.
    @Binding var selectedKey: String?
    var reselects = 0
    let onAddTest: () -> Void
    let deleteAction: (TestsViewModel.Tile) -> (() async throws -> Void)?
#if DEBUG
    /// For tests: the board shown for the chosen test, already holding rows.
    var seededBoard: TestLeaderboardViewModel?
#endif

    private var shownTile: TestsViewModel.Tile? {
        viewModel.tiles.first { $0.test.key == selectedKey } ?? viewModel.tiles.first
    }

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            TestsWideListColumn(
                viewModel: viewModel,
                mode: mode,
                selectedKey: shownTile?.test.key,
                reselects: reselects,
                onSelect: { selectedKey = $0 },
                onAddTest: onAddTest
            )
            .frame(width: Tokens.Wide.rankingsListWidth)
            if let tile = shownTile {
                board(for: tile)
                    // A board of its own for each test, opening on the rower's group as on the phone.
                    .id(tile.test.key)
            }
        }
        .background(Tokens.Base.ground)
        .ignoresSafeArea(edges: .bottom)
    }

    private func board(for tile: TestsViewModel.Tile) -> TestsWideBoardColumn {
#if DEBUG
        if let seededBoard {
            return TestsWideBoardColumn(viewModel: seededBoard, onDelete: deleteAction(tile), onDeleted: { selectedKey = nil })
        }
#endif
        return TestsWideBoardColumn(test: tile.test, onDelete: deleteAction(tile), onDeleted: { selectedKey = nil })
    }
}
