//
//  RowerCalendarView.swift
//  Rowing Pals
//

import SwiftUI

/// The rower's **Calendar** tab (RowerCalendar; decisions 68, 114): "Say which sessions you can
/// make" for this week and next, then a month with your week opened — each day's sessions as chips
/// with your answer — the day you picked with Available · Can't on each session, and the races
/// coming up with "Can you race?". Tapping a session opens it.
struct RowerCalendarView: View {
    /// Taps on the tab while it's showing: scroll to the top and refresh (decision 27).
    var reselects = 0

    @State private var viewModel = RowerCalendarViewModel()
    /// Mine or the whole club's water sessions (Settings → Boats, decision 79).
    @AppStorage(WaterCalendarScope.storageKey) private var waterScope: WaterCalendarScope = .club

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let error = viewModel.errorMessage {
                    Text(error)
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                        .padding(.horizontal, 4)
                        .padding(.bottom, Tokens.Spacing.loose)
                }
                if !viewModel.hasLoaded {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding(.top, 40)
                } else {
                    RowerCalendarContent(viewModel: viewModel)
                }
                Color.clear.frame(height: Tokens.Spacing.tabScrollBottom)
            }
            .padding(.horizontal, Tokens.Spacing.screen)
            .padding(.top, 4)
        }
        .scrollIndicators(.hidden)
        .scrollsToTopOnReselect(reselects) { await viewModel.load() }
        .safeAreaInset(edge: .top, spacing: 0) { header }
        .background(Tokens.Base.ground)
        .tracksFloatingBar()
        .ignoresSafeArea(edges: .bottom)
        // Runs at first and again whenever the month changes.
        .task(id: viewModel.month) { await viewModel.load() }
        .refreshable { await viewModel.load() }
        .onReceive(NotificationCenter.default.publisher(for: .rowerClubChanged)) { _ in
            Task { await viewModel.load() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .practiceAnswered)) { _ in
            Task { await viewModel.load() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .calendarChanged)) { _ in
            Task { await viewModel.load() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .boatsChanged)) { _ in
            Task { await viewModel.load() }
        }
        .onChange(of: waterScope) { Task { await viewModel.load() } }
    }

    private var header: some View {
        HStack(spacing: Tokens.Spacing.gap) {
            Text("Calendar")
                .textStyle(Typography.largeTitle)
                .foregroundStyle(Tokens.Ink.primary)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
        }
        .padding(.top, Tokens.Spacing.tight)
        .padding(.horizontal, Tokens.Spacing.headerHorizontal)
        .padding(.bottom, 14)
        .frame(minHeight: Tokens.Size.headerMinHeight)
        .background(Tokens.Base.ground)
    }
}
