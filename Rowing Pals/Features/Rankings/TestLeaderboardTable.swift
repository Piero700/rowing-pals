//
//  TestLeaderboardTable.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Rankings screen's board for one test (decision 118): a table with # · Rower · Time ·
/// Split · Rate · Date, in the group the filters choose. The #1 row is in the rank colour, your row
/// is tinted, and a typed-in best keeps its ENTERED mark and has no rate.
struct TestLeaderboardTable: View {
    @State private var viewModel: TestLeaderboardViewModel
    let filters: RankingsFilters
    @AppStorage(PaceDisplay.storageKey) private var paceDisplay: PaceDisplay = .split

    init(test: StandardTest, filters: RankingsFilters = .initial) {
        _viewModel = State(initialValue: TestLeaderboardViewModel(test: test, filters: filters))
        self.filters = filters
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if viewModel.rows.isEmpty {
                TestLeaderboardTableEmpty(
                    label: viewModel.test.label,
                    errorMessage: viewModel.errorMessage,
                    isLoading: viewModel.isLoading
                )
            } else {
                GroupedSection {
                    TestLeaderboardTableHeader(
                        timeLabel: viewModel.test.isDurationBased ? "Distance" : "Time",
                        splitLabel: paceDisplay.label
                    )
                    ForEach(viewModel.rows) { row in
                        GroupedDivider()
                        TestLeaderboardTableRow(
                            row: row,
                            isViewer: row.id == viewModel.viewerId,
                            showsLevel: filters.level == nil
                        )
                    }
                }
            }
        }
        .task { await viewModel.reload() }
        .onChange(of: filters) { _, new in viewModel.filters = new }
        // A club joined or left elsewhere changes who's on the My club board.
        .onReceive(NotificationCenter.default.publisher(for: .rowerClubChanged)) { _ in
            Task { await viewModel.reload() }
        }
    }
}
