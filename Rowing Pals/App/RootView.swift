//
//  RootView.swift
//  Rowing Pals
//

import SwiftUI

/// The app shell. Redesigned 2026-09-17 (phase A) to match
/// docs/design/rowing-pals-redesign-handoff-v2.md §4: the bottom nav is
/// two separate floating glass shapes, not one bar — a
/// Feed/Rankings/Profile pill plus a standalone circular Log button — so
/// this hand-builds tab switching instead of a native `TabView` (which can
/// only float one unified bar). See `FloatingTabBar` and
/// `FloatingBarVisibility` for the bar itself and the scroll-linked
/// behaviour that replaces `.tabBarMinimizeBehavior`.
///
/// Real-device feedback (2026-09-17) fixed two structural issues here,
/// not just tuning:
///
/// 1. All three tabs are instantiated once, up front, and shown/hidden
///    with opacity + `allowsHitTesting` — **not** a `switch` that creates
///    a fresh view every time you change tabs. A `switch`-built view loses
///    identity on every switch: a brand-new `FeedViewModel` means a reset
///    scroll position and a full reload each time you come back to a tab,
///    which is exactly what read as "can't smoothly move between tabs" —
///    native `TabView` keeps every tab alive for this reason, and losing
///    that was a real regression, not a preference.
/// 2. `FloatingTabBar` sits in `content`'s own `.overlay(alignment: .bottom)`
///    rather than a sibling in a bespoke `ZStack` inside a `GeometryReader`
///    — `.overlay` is the pattern already proven elsewhere in this codebase
///    for floating UI on top of a `ScrollView` (e.g. `MetresLeaderboardView`'s
///    pinned row) and composes hit-testing predictably; taps meant for the
///    bar were occasionally reaching a feed card underneath instead with
///    the old structure. No extra minimum bottom padding either — SwiftUI
///    already keeps an `.overlay` clear of the safe area on its own, which
///    also happens to sit the bar closer to the true bottom edge, matching
///    the Instagram-style closeness asked for.
struct RootView: View {
    private enum RootTab: Hashable {
        case feed, rankings, calendar, profile
    }

    @State private var selection: RootTab = .feed
    @State private var isShowingPostSheet = false
    /// The workout a Feed card's "Log it" chose; nil when Log was opened on its own.
    @State private var logWorkoutId: UUID?
    @State private var barVisibility = FloatingBarVisibility()
    /// Redesign phase E: a rower's profile (and the people lists reached from
    /// it) opens over the tabs. Features raise an `AppRoute` through the
    /// `navigate` environment action; this is the one place that turns it
    /// into a screen.
    @State private var presentedRoute: AppRoute?
    /// The share picture (decision 110) opens as a sheet over the tabs.
    @State private var shareRoute: AppRoute?
    /// A tapped push alert's post arrives here (docs/design/v2-decisions.md #19).
    @State private var push = PushNotificationService.shared
    @State private var membershipMonitor = MembershipMonitor()
    /// Counts taps on a tab while it's already showing; that tab scrolls to the top and
    /// refreshes (decision 27).
    @State private var reselects: [RootTab: Int] = [:]
    /// False for a coach-only account, which has no Log button (decision 34).
    @State private var isRower = true
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(Appearance.storageKey) private var appearance: Appearance = .dark

    /// House/bar-chart/person — matches the prototype's actual inline SVG
    /// icon defs (`#home`/`#rank`/`#user`), not a guess at "something
    /// feed-like" — confirmed against the prototype file directly, not
    /// just the earlier design summary.
    private static let items: [FloatingTabBar<RootTab>.Item] = [
        .init(tab: .feed, label: "Feed", icon: .home),
        .init(tab: .rankings, label: "Rankings", icon: .rankings),
        // Practices, races and workouts for the week, and the rower's answers (decision 68).
        .init(tab: .calendar, label: "Calendar", icon: .calendar),
        .init(tab: .profile, label: "Profile", icon: .profile)
    ]

    var body: some View {
        content
            .overlay {
                // The bar places itself: along the foot of the screen, or upright in the window's
                // right-hand strip where there is one (the iPhone Duo, open and folded).
                FloatingTabBar(
                    items: Self.items,
                    selection: $selection,
                    onReselect: { tab in reselects[tab, default: 0] += 1 },
                    showsLog: isRower,
                    onTapLog: { isShowingPostSheet = true }
                )
            }
            .environment(barVisibility)
            // The first-run tour (decision 109), over the tabs and the bar.
            .modifier(FirstRunTour(mode: .rowing, steps: TourRules.rowerSteps(showsLog: isRower),
                                   barVisibility: barVisibility,
                                   onStep: { step in
                                       if case .tab(let label) = step.target,
                                          let tab = Self.items.first(where: { $0.label == label })?.tab {
                                           selection = tab
                                       }
                                   },
                                   onFinish: { selection = .feed }))
            // After the overlay and the tour, so the tab bar and the tour's card see the width and
            // the bar's placement too.
            .measuresLayoutWidth()
            .measuresTabBarPlacement()
            .environment(\.navigate, NavigateAction { route in
                if route == .log {
                    // A coach-only account never logs a session.
                    logWorkoutId = nil
                    if isRower { isShowingPostSheet = true }
                } else if case .logWorkout(let workoutId) = route {
                    logWorkoutId = workoutId
                    if isRower { isShowingPostSheet = true }
                } else if route.isShareSheet {
                    shareRoute = route
                } else {
                    presentedRoute = route
                }
            })
            .sheet(item: $shareRoute) { route in
                ShareRouteSheet(route: route)
            }
            // v3: Log opens capture as a full-screen modal, no tab bar.
            .fullScreenCover(isPresented: $isShowingPostSheet) {
                PostSheetView(workoutId: logWorkoutId)
            }
            .fullScreenCover(item: $presentedRoute) { route in
                RouteHost(root: route)
            }
            .task { await push.start() }
            .task { await loadAccountType() }
            .onReceive(NotificationCenter.default.publisher(for: .rowerClubChanged)) { _ in
                Task { await loadAccountType() }
            }
            // An admin elsewhere can accept, remove or promote this rower; reload when they do.
            .task { await membershipMonitor.run() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { Task { await membershipMonitor.check() } }
            }
            .onChange(of: push.opensFeed, initial: true) {
                guard push.opensFeed else { return }
                push.opensFeed = false
                selection = .feed
            }
            .onChange(of: push.opensRankings, initial: true) {
                guard push.opensRankings else { return }
                push.opensRankings = false
                selection = .rankings
            }
            .onChange(of: push.opensCalendar, initial: true) {
                guard push.opensCalendar else { return }
                push.opensCalendar = false
                selection = .calendar
            }
            .onChange(of: push.pendingRoute, initial: true) {
                // Next run loop: on a launch from an alert, the window is still being set up.
                Task { openPendingRoute() }
            }
    }

    private func loadAccountType() async {
        guard let viewer = try? await ViewerContext.shared.current() else { return }
        isRower = viewer.isRower
    }

    /// Opens a tapped alert's post over whatever is showing (see `AlertRoutePresenter`).
    private func openPendingRoute() {
        guard let route = push.pendingRoute,
              AlertRoutePresenter.present(route, colorScheme: appearance.colorScheme) else { return }
        push.pendingRoute = nil
    }

    /// All four live simultaneously — see the doc comment above for why.
    private var content: some View {
        ZStack {
            tab(.feed) {
                AdaptiveSplit(kind: .feed, listWidth: Tokens.Wide.feedListWidth) {
                    FeedView(reselects: reselects[.feed, default: 0])
                }
            }
            tab(.rankings) { RankingsView(reselects: reselects[.rankings, default: 0]) }
            tab(.calendar) {
                AdaptiveSplit(kind: .rowerCalendar, listWidth: Tokens.Wide.rowerCalendarListWidth) {
                    RowerCalendarView(reselects: reselects[.calendar, default: 0])
                }
            }
            tab(.profile) { ProfileView(reselects: reselects[.profile, default: 0]) }
        }
        // Reaches the physical bottom edge so the nav can sit 6 pt above it, as in v3; each
        // tab's scroll view already runs under the bottom safe area.
        .ignoresSafeArea(.container, edges: .bottom)
    }

    private func tab(_ tab: RootTab, @ViewBuilder content: () -> some View) -> some View {
        content()
            .opacity(selection == tab ? 1 : 0)
            // Screens swap at once, like a standard iOS tab bar; only the bar's thumb slides.
            // (The thumb's spring used to cross-fade all three screens, glass and all, for about
            // half a second on every tab tap.)
            .animation(nil, value: selection)
            .allowsHitTesting(selection == tab)
    }
}

#Preview {
    RootView()
}
