//
//  ProfileView.swift
//  Rowing Pals
//

import Combine
import SwiftUI

/// Screen 06 — Profile, to v3 (`docs/design/v3/RP Screen.dc.html` §06): pinned "Profile" title
/// with a glass Settings button; centred 76 pt avatar, name and "Club · Level"; Followers and
/// Following counts; Find rowers; a 4-up stats card; Overview / PBs / Posts. Overview holds the
/// top two PBs, the estimate cards, the weekly volume chart, the consistency grid and the most
/// recent workout.
///
/// Another rower's profile (`viewing` set) follows v3 §08 exactly (decisions 20–22): "Rower
/// profile" header, identity, full-width Follow, counts, this week's volume, two personal bests
/// and their ranks within their own club. Only the lock card shows when their account is
/// private and not approved (phase E).
struct ProfileView: View {
    private enum Tab: Int, CaseIterable {
        case overview, pbs, posts
        var label: String {
            switch self {
            case .overview: "Overview"
            case .pbs: "PBs"
            case .posts: "Posts"
            }
        }
    }

    /// A distance Profile predicts, and what to call it.
    struct PredictedDistance: Identifiable, Hashable {
        let title: String
        let metres: Double
        var id: Double { metres }
    }

    /// Decision 31: the 2k and 5k cards.
    static let predictedDistances = [
        PredictedDistance(title: "2k", metres: 2000),
        PredictedDistance(title: "5k", metres: 5000),
    ]

    private let viewing: UUID?
    /// Goes up by one each time Profile is tapped while already selected (decision 27).
    private let reselects: Int
    @State private var viewModel: ProfileViewModel
    @State private var expandedTest: StandardTest?
    /// The prediction whose "How we got this" sheet is open (decision 31).
    @State private var explainedTarget: PredictedDistance?
    @State private var isShowingSettings = false
    @State private var isShowingAllPBs = false
    @State private var tab: Tab = .overview
    @Environment(\.layoutWidth) private var layoutWidth
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    /// The post a press-and-hold on the Posts grid asked to delete (decision 63).
    @State private var postToDelete: UUID?
    @State private var deleteError: String?
    @Environment(\.dismiss) private var dismiss

    init(viewing: UUID? = nil, reselects: Int = 0) {
        self.viewing = viewing
        self.reselects = reselects
        _viewModel = State(initialValue: ProfileViewModel(userId: viewing))
    }

#if DEBUG
    /// For tests, which hand in a view model that already holds a rower.
    init(viewing: UUID? = nil, viewModel: ProfileViewModel) {
        self.viewing = viewing
        self.reselects = 0
        _viewModel = State(initialValue: viewModel)
    }
#endif

    var body: some View {
        content
        .scrollIndicators(.hidden)
        .safeAreaInset(edge: .top, spacing: 0) {
            if viewing == nil {
                ProfileHeaderBar { isShowingSettings = true }
            } else {
                ScreenHeader(title: "Rower profile") { dismiss() }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .background(Tokens.Base.ground)
        .ignoresSafeArea(edges: .bottom)
        .task { await viewModel.load() }
        .pullToRefresh { ViewerContext.shared.invalidate(); await viewModel.load() }
        // A post deleted here or on its own page leaves the grid and the totals (decision 63).
        // Also after Check your splits: the post's metres and PBs may have moved.
        .onReceive(NotificationCenter.default.publisher(for: .sessionDeleted)
            .merge(with: NotificationCenter.default.publisher(for: .sessionCorrected))) { _ in
            Task { await viewModel.load() }
        }
        // A post made private or visible on its own page shows its new state here (decision 106).
        .onReceive(NotificationCenter.default.publisher(for: .sessionPrivacyChanged)) { _ in
            Task { await viewModel.load() }
        }
        .alert("Delete this post?", isPresented: Binding(
            get: { postToDelete != nil },
            set: { if !$0 { postToDelete = nil } }
        )) {
            Button("Cancel", role: .cancel) { postToDelete = nil }
            Button("Delete", role: .destructive) {
                guard let id = postToDelete else { return }
                postToDelete = nil
                Task {
                    do { try await SessionService.delete(id) } catch { deleteError = error.localizedDescription }
                }
            }
        } message: {
            Text(SessionService.deleteWarning)
        }
        .alert("Couldn't delete the post", isPresented: Binding(
            get: { deleteError != nil },
            set: { if !$0 { deleteError = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(deleteError ?? "")
        }
        .onReceive(NotificationCenter.default.publisher(for: .rowerClubChanged)) { _ in
            Task { await viewModel.load() }
        }
        .sheet(item: $explainedTarget) { target in
            PredictionDetailView(title: target.title, prediction: viewModel.predictions[target.metres])
        }
        .fullScreenCover(item: $expandedTest) { test in
            PBHistoryView(test: test, userId: viewing)
        }
        .fullScreenCover(isPresented: $isShowingAllPBs) {
            AllPersonalBestsView(tiles: viewModel.pbTiles)
        }
        .settingsSheet(isPresented: $isShowingSettings, onDismiss: { Task { await viewModel.load() } })
    }

    // MARK: - Content

    private var isWide: Bool { layoutWidth == .wide }

    @ViewBuilder
    private var content: some View {
        if isWide {
            // The phone's pieces in the phone's order, across two columns (decision 118, revised
            // 2026-12-12): who it is, the followers and the figures left; the rest right.
            // A tap on the tab and the floating bar follow the right-hand column, the one that scrolls far.
            ProfileWideColumns(reselects: reselects, refresh: reload) {
                VStack(alignment: .leading, spacing: 0) {
                    ProfileIdentity(viewModel: viewModel, isOtherRower: isOtherRower)
                    ProfileSocialRow(viewModel: viewModel, isOtherRower: isOtherRower)
                    if !isOtherRower && !viewModel.isLocked {
                        ProfileStatsCard(stats: ownStats)
                    }
                }
            } right: {
                VStack(alignment: .leading, spacing: 0) {
                    if isOtherRower {
                        ProfileOtherRowerSections(viewModel: viewModel) { expandedTest = $0 }
                    } else if viewModel.isLocked {
                        ProfilePrivateCard()
                            .padding(.top, Tokens.Spacing.loose)
                    } else {
                        ownTabs
                    }
                }
            }
            .padding(.horizontal, Tokens.Spacing.screen)
        } else {
            ScrollView {
                compactSections
            }
            .scrollsToTopOnReselect(reselects, refresh: reload)
            .tracksFloatingBar()
        }
    }

    private func reload() async {
        ViewerContext.shared.invalidate()
        await viewModel.load()
    }

    private var compactSections: some View {
        VStack(alignment: .leading, spacing: 0) {
            ProfileIdentity(viewModel: viewModel, isOtherRower: isOtherRower)
            ProfileSocialRow(viewModel: viewModel, isOtherRower: isOtherRower)

            if isOtherRower {
                ProfileOtherRowerSections(viewModel: viewModel) { expandedTest = $0 }
            } else if viewModel.isLocked {
                ProfilePrivateCard()
                    .padding(.top, Tokens.Spacing.loose)
            } else {
                ProfileStatsCard(stats: ownStats)
                ownTabs
            }

            Color.clear.frame(height: tabBarPlacement.scrollBottom)
        }
        .padding(.horizontal, Tokens.Spacing.screen)
    }

    /// Overview / PBs / Posts and the chosen one's content, as on the phone.
    @ViewBuilder
    private var ownTabs: some View {
        PillSegmentedControl(
            options: Tab.allCases.map(\.label),
            selection: Binding(get: { tab.rawValue }, set: { tab = Tab(rawValue: $0) ?? .overview })
        )
        .padding(.top, Tokens.Spacing.loose)

        switch tab {
        case .overview:
            ProfileOverview(
                viewModel: viewModel,
                onOpenTest: { expandedTest = $0 },
                onShowAllPBs: { isShowingAllPBs = true },
                onExplain: { explainedTarget = $0 }
            )
        case .pbs:
            ProfilePBGrid(tiles: viewModel.pbTiles) { expandedTest = $0 }
        case .posts:
            ProfilePostsGrid(viewModel: viewModel) { postToDelete = $0 }
        }
    }

    private var ownStats: [ProfileStatsCard.Stat] {
        [
            .init(value: ProfileStatsCard.compactMetres(currentWeekVolumeM), label: "weekly volume"),
            .init(value: "\(viewModel.seasonSessionCount)", label: "sessions"),
            .init(value: "\(pbCount)", label: "PBs"),
            .init(value: "\(viewModel.streakDays)", label: "streak days")
        ]
    }

    // MARK: - Figures

    /// Someone else's profile, reached from a post, a list or a search.
    private var isOtherRower: Bool {
        viewing != nil && !viewModel.isOwnProfile
    }

    private var currentWeekVolumeM: Int {
        viewModel.weeklyVolumes.first(where: \.isCurrentWeek)?.distanceM ?? 0
    }

    private var pbCount: Int {
        viewModel.pbTiles.filter(\.hasResult).count
    }
}

#Preview {
    ProfileView()
}
