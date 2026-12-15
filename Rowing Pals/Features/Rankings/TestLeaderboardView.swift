//
//  TestLeaderboardView.swift
//  Rowing Pals
//

import SwiftUI

/// Screen 6B — one standard distance's leaderboard. Male/Female on top,
/// All/Novice/Senior beneath, filtering on the snapshot columns baked into
/// each `test_results` row — never the rower's live profile (task 11's
/// whole point). Works for any of the nine standard tests, not just 2k.
struct TestLeaderboardView: View {
    @State private var viewModel: TestLeaderboardViewModel
    @Environment(\.dismiss) private var dismiss
    /// Redesign phase D — single Filters sheet replacing the two stacked
    /// inline segmented controls, see RankingsFilters.swift.
    @State private var isShowingFilters = false
    /// Deletes this club test (decision 28); nil for a standard test, or a rower who can't.
    private let onDelete: (() async throws -> Void)?
    @State private var isConfirmingDelete = false
    @State private var deleteError: String?

    init(test: StandardTest, onDelete: (() async throws -> Void)? = nil) {
        _viewModel = State(initialValue: TestLeaderboardViewModel(test: test))
        self.onDelete = onDelete
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.gap) {

                if let deleteError {
                    Text(deleteError)
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                }

                RankingsFiltersPill(text: viewModel.filters.captionText) { isShowingFilters = true }

                TestLeaderboardList(viewModel: viewModel)

                Color.clear.frame(height: 100)
            }
            .padding(.horizontal, Tokens.Spacing.screen)
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            // v4: the shared header, title centred; a club test's delete button on the right.
            ScreenHeader(title: viewModel.test.label, onBack: { dismiss() }) {
                if onDelete != nil {
                    GlassIconButton(icon: .trash, accessibilityLabel: "Delete test", tint: Tokens.System.error) {
                        isConfirmingDelete = true
                    }
                }
            }
        }
        .background(Tokens.Base.ground)
        .edgeSwipeToDismiss()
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
            dismiss()
        } catch {
            deleteError = error.localizedDescription
        }
    }

}

#Preview {
    TestLeaderboardView(test: StandardTest.all[2])
}
