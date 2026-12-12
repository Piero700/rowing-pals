//
//  TestsWideBoardColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Rankings screen's right column: the chosen test's name, the Filters pill (and a club
/// test's Delete) over its leaderboard table.
struct TestsWideBoardColumn: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    @Bindable var viewModel: TestsViewModel
    let tile: TestsViewModel.Tile
    /// Deletes this club test (decision 28); nil for a standard test, or a rower who can't.
    let onDelete: (() async throws -> Void)?
    let onDeleted: () -> Void

    @State private var isShowingFilters = false
    @State private var isConfirmingDelete = false
    @State private var deleteError: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
                HStack(spacing: Tokens.Spacing.gap) {
                    Text(tile.test.label)
                        .textStyle(Typography.cardTitle)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: Tokens.Spacing.tight)
                    RankingsFiltersPill(text: viewModel.filters.captionText) { isShowingFilters = true }
                    if onDelete != nil {
                        GlassIconButton(icon: .trash, accessibilityLabel: "Delete test", tint: Tokens.System.error) {
                            isConfirmingDelete = true
                        }
                    }
                }
                if let deleteError {
                    Text(deleteError)
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                }
                TestLeaderboardTable(test: tile.test, filters: viewModel.filters)
                    .id(tile.test.key)
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
            .padding(.trailing, Tokens.Spacing.screen)
            .padding(.top, Tokens.Spacing.caption)
        }
        .scrollIndicators(.hidden)
        .tracksFloatingBar()
        .sheet(isPresented: $isShowingFilters) {
            RankingsFiltersSheet(filters: $viewModel.filters, ownGroup: viewModel.ownGroup)
        }
        .alert("Delete the \(tile.test.label) test?", isPresented: $isConfirmingDelete) {
            Button("Delete", role: .destructive) { Task { await delete() } }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Its leaderboard and every result posted to it are deleted for the whole club. The sessions stay on the feed.")
        }
    }

    private func delete() async {
        guard let onDelete else { return }
        deleteError = nil
        do {
            try await onDelete()
            onDeleted()
        } catch {
            deleteError = error.localizedDescription
        }
    }
}
