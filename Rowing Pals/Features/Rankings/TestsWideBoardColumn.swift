//
//  TestsWideBoardColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Rankings screen's right column: the phone's board for the chosen test (its name, the
/// Filters pill, a club test's Delete, then the board's rows) at the pane's width.
struct TestsWideBoardColumn: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    @State private var viewModel: TestLeaderboardViewModel
    /// Deletes this club test (decision 28); nil for a standard test, or a rower who can't.
    let onDelete: (() async throws -> Void)?
    let onDeleted: () -> Void

    @State private var isShowingFilters = false
    @State private var isConfirmingDelete = false
    @State private var deleteError: String?

    init(test: StandardTest, onDelete: (() async throws -> Void)?, onDeleted: @escaping () -> Void) {
        _viewModel = State(initialValue: TestLeaderboardViewModel(test: test))
        self.onDelete = onDelete
        self.onDeleted = onDeleted
    }

#if DEBUG
    /// For tests, which hand in a board that already holds rows.
    init(viewModel: TestLeaderboardViewModel, onDelete: (() async throws -> Void)?, onDeleted: @escaping () -> Void) {
        _viewModel = State(initialValue: viewModel)
        self.onDelete = onDelete
        self.onDeleted = onDeleted
    }
#endif

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.gap) {
                HStack(spacing: Tokens.Spacing.gap) {
                    Text(viewModel.test.label)
                        .textStyle(Typography.cardTitle)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: Tokens.Spacing.tight)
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
                RankingsFiltersPill(text: viewModel.filters.captionText) { isShowingFilters = true }
                TestLeaderboardList(viewModel: viewModel)
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
            .padding(.trailing, Tokens.Spacing.screen)
            .padding(.top, Tokens.Spacing.caption)
        }
        .scrollIndicators(.hidden)
        .tracksFloatingBar()
        .task { await viewModel.loadInitial() }
        .pullToRefresh { await viewModel.reload() }
        // A club joined or left elsewhere changes who's on the My club board.
        .onReceive(NotificationCenter.default.publisher(for: .rowerClubChanged)) { _ in
            Task { await viewModel.reload() }
        }
        .sheet(isPresented: $isShowingFilters) {
            RankingsFiltersSheet(filters: $viewModel.filters, ownGroup: viewModel.ownGroup)
        }
        .alert("Delete the \(viewModel.test.label) test?", isPresented: $isConfirmingDelete) {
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
