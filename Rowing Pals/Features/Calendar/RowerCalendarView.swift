//
//  RowerCalendarView.swift
//  Rowing Pals
//

import SwiftUI

/// The rower's **Calendar** tab (RowerCalendar; decisions 68, 115): "Say which sessions you can
/// make" for this week and next, then a month with your week opened — each day's sessions as chips
/// with your answer — the day you picked with Available · Can't on each session, and the races
/// coming up with "Can you race?". Tapping a session opens it.
struct RowerCalendarView: View {
    /// Taps on the tab while it's showing: scroll to the top and refresh (decision 27).
    var reselects = 0

    @State private var viewModel: RowerCalendarViewModel
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    /// Mine or the whole club's water sessions (Settings → Boats, decision 79).
    @AppStorage(WaterCalendarScope.storageKey) private var waterScope: WaterCalendarScope = .club

    init(reselects: Int = 0) {
        self.reselects = reselects
        _viewModel = State(initialValue: RowerCalendarViewModel())
    }

#if DEBUG
    /// For tests, which hand in a view model that already holds a month.
    init(viewModel: RowerCalendarViewModel) {
        _viewModel = State(initialValue: viewModel)
    }
#endif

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
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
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
        // Wide: the next practice (else race, else water session) opens beside the list until the
        // rower picks one, and a pick the loaded month no longer holds gives way to it.
        .defaultDetail(RowerCalendarRules.defaultDetail(
            practices: viewModel.practices, water: viewModel.water.map(\.session), events: viewModel.events,
            now: Date(), calendar: viewModel.calendar))
        .liveDetailRoutes(liveRoutes)
        // Runs at first and again whenever the month changes.
        .task(id: viewModel.month) { await viewModel.load() }
        .pullToRefresh { await viewModel.load() }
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

    /// Every session, water session and race the month shows.
    private var liveRoutes: Set<AppRoute> {
        Set(viewModel.practices.map { AppRoute.practice($0.id) })
            .union(viewModel.water.map { AppRoute.rowerWaterSession($0.session.id) })
            .union(viewModel.events.map { AppRoute.event($0.id) })
    }
}
