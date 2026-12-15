//
//  TestsView.swift
//  Rowing Pals
//

import SwiftUI

/// Screen 6A — distance picker. Each tile shows the user's own PB for that
/// distance/time, or a quiet "—" if they haven't set one — the grid doubles
/// as a personal scoreboard. Tapping a tile opens its full leaderboard.
struct TestsView: View {
    @State private var viewModel = TestsViewModel()
    @State private var selectedTile: TestsViewModel.Tile?
    @Environment(\.layoutWidth) private var layoutWidth
    @State private var ownSelectedKey: String?
    @State private var isAddingTest = false
    /// False when embedded under `RankingsView` (redesign, phase A) — this
    /// screen's own title is replaced by `RankingsHeader` there instead.
    var showsOwnTitle = true
    /// Only used when `showsOwnTitle` is false — see `RankingsView`.
    var mode: Binding<RankingsMode>?
    /// Goes up by one each time Rankings is tapped while already selected (decision 27).
    var reselects = 0
    /// The chosen test on a wide window; `RankingsView` keeps it so it survives a fold.
    var selectedKey: Binding<String?>?

    var body: some View {
        Group {
            if layoutWidth == .wide {
                TestsWideView(
                    viewModel: viewModel,
                    mode: mode,
                    selectedKey: selectedKey ?? $ownSelectedKey,
                    reselects: reselects,
                    onAddTest: { isAddingTest = true },
                    deleteAction: { deleteAction(for: $0) }
                )
            } else {
                compactBody
            }
        }
        .task { await viewModel.loadOwnPBs() }
        .sheet(isPresented: $isAddingTest) {
            AddClubTestView(existing: viewModel.clubTests.tests) { await viewModel.loadOwnPBs() }
        }
        // Joining or leaving a club changes which club tests show.
        .onReceive(NotificationCenter.default.publisher(for: .rowerClubChanged)) { _ in
            Task { await viewModel.loadOwnPBs() }
        }
    }

    private var compactBody: some View {
        // Direct ScrollView child, same constraint as FeedView — see its comment.
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if showsOwnTitle {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Tests")
                            .textStyle(Typography.bigResult)
                            .foregroundStyle(Tokens.Ink.primary)
                        Text("Your bests, and where they rank.")
                            .textStyle(Typography.bodySecondary)
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                    .padding(.top, Tokens.Spacing.tight)
                } else if let mode {
                    RankingsHeader(mode: mode)
                }

                if viewModel.groupCaption != nil {
                    TestsGroupBestSection(viewModel: viewModel) { key in
                        selectedTile = viewModel.tiles.first { $0.test.key == key }
                        selectedKey?.wrappedValue = key
                    }
                }

                if viewModel.groupCaption != nil {
                    Text("Your results")
                        .textStyle(Typography.overline)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .padding(.horizontal, 2)
                        .padding(.bottom, -8)
                }

                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Tokens.Spacing.gap), count: 3), spacing: Tokens.Spacing.gap) {
                    ForEach(viewModel.tiles) { tile in
                        TestDistanceTile(tile: tile)
                            .asButton { selectedTile = tile; selectedKey?.wrappedValue = tile.test.key }
                    }
                    // Club admins and up add their club's own tests (decision 28).
                    if viewModel.clubTests.canManage {
                        TestAddTile()
                            .asButton { isAddingTest = true }
                            .accessibilityLabel("Add a club test")
                    }
                }

                Color.clear.frame(height: 100)
            }
            .padding(.horizontal, 16)
        }
        .scrollsToTopOnReselect(reselects) { ViewerContext.shared.invalidate(); await viewModel.loadOwnPBs() }
        .background(Tokens.Base.ground)
        .tracksFloatingBar()
        .ignoresSafeArea(edges: .bottom)
        .pullToRefresh { ViewerContext.shared.invalidate(); await viewModel.loadOwnPBs() }
        .fullScreenCover(item: $selectedTile) { tile in
            TestLeaderboardView(test: tile.test, onDelete: deleteAction(for: tile))
        }
    }

    /// Only a club test, and only for its admins and up.
    private func deleteAction(for tile: TestsViewModel.Tile) -> (() async throws -> Void)? {
        guard let clubTest = tile.clubTest, viewModel.clubTests.canManage else { return nil }
        return { try await viewModel.delete(clubTest) }
    }

}

#Preview {
    TestsView()
}
