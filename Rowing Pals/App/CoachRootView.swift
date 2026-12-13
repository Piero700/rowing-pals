//
//  CoachRootView.swift
//  Rowing Pals
//

import SwiftUI

/// The coach version's shell (decision 67): its own floating bar — Rowers, Workouts, Boats and
/// Calendar in the glass pill, the solid + beside it, which asks Land session, Water session or
/// Announcement —
/// built like the rower's `RootView`.
///
/// Every tab lives at once and is shown or hidden, so each keeps its scroll position. Anything a
/// tab opens appears full screen over the bar through `RouteHost`, as in the rower version; when it
/// closes, the tabs reload, so a new workout or a changed squad shows straight away.
struct CoachRootView: View {
    private enum CoachTab: Hashable {
        case rowers, workouts, boats, calendar
    }

    @State private var selection: CoachTab = .rowers
    @State private var barVisibility = FloatingBarVisibility()
    @State private var presentedRoute: AppRoute?
    /// The Boats tab's open boat, kept here so a fold or unfold hands it over with its edits (decision 118).
    @State private var openBoat = OpenBoatDraft()
    /// True while an unfold closes the phone's boat page so the pane can take it.
    @State private var isHandingBoatToPane = false
    /// The share picture (decision 110) opens as a sheet over the tabs.
    @State private var shareRoute: AppRoute?
    /// + asks Land session or Water session; the choice opens once the sheet has gone.
    @State private var isChoosingNew = false
    @State private var chosenRoute: AppRoute?
    @State private var reselects: [CoachTab: Int] = [:]
    /// Counts screens closed over the tabs; each tab reloads when it changes.
    @State private var refreshes = 0
    @State private var push = PushNotificationService.shared
    @State private var membershipMonitor = MembershipMonitor()
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(Appearance.storageKey) private var appearance: Appearance = .dark

    private static let items: [FloatingTabBar<CoachTab>.Item] = [
        .init(tab: .rowers, label: "Rowers", icon: .people),
        .init(tab: .workouts, label: "Workouts", icon: .stopwatch),
        .init(tab: .boats, label: "Boats", icon: .boat),
        .init(tab: .calendar, label: "Calendar", icon: .calendar)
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
                    logLabel: "New: session or announcement",
                    onTapLog: { isChoosingNew = true }
                )
            }
            .environment(barVisibility)
            // The first-run tour (decision 109), over the tabs and the bar.
            .modifier(FirstRunTour(mode: .coaching, steps: TourRules.coachSteps,
                                   barVisibility: barVisibility,
                                   onStep: { step in
                                       if case .tab(let label) = step.target,
                                          let tab = Self.items.first(where: { $0.label == label })?.tab {
                                           selection = tab
                                       }
                                   },
                                   onFinish: { selection = .rowers }))
            // After the overlay and the tour, so the tab bar and the tour's card see the width and
            // the bar's placement too.
            .measuresLayoutWidth()
            .measuresTabBarPlacement()
            .environment(\.navigate, NavigateAction { route in
                // A coach logs nothing here: Log belongs to the rower version.
                if route == .log { return }
                if case .logWorkout = route { return }
                if route.isShareSheet {
                    shareRoute = route
                } else {
                    present(route)
                }
            })
            .sheet(item: $shareRoute) { route in
                ShareRouteSheet(route: route)
            }
            .sheet(isPresented: $isChoosingNew, onDismiss: {
                if let route = chosenRoute {
                    chosenRoute = nil
                    present(route)
                }
            }) {
                NewSessionSheet { route in
                    chosenRoute = route
                    isChoosingNew = false
                }
            }
            .fullScreenCover(item: $presentedRoute, onDismiss: closedRoute) { route in
                RouteHost(root: route)
                    .environment(\.openBoatDraft, openBoat)
                    .environment(\.sharedBoatRoute, openBoat.coverRoute)
            }
            .environment(\.openBoatDraft, openBoat)
            .onAppear { setUpBoatHandOver() }
            .task { await push.start() }
            .task { await membershipMonitor.run() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { Task { await membershipMonitor.check() } }
            }
            .onChange(of: push.pendingRoute, initial: true) {
                // Next run loop: on a launch from an alert, the window is still being set up.
                Task { openPendingRoute() }
            }
    }

    /// Opens a route over the tabs. A boat opened from the Boats tab shares the open boat's edits.
    private func present(_ route: AppRoute) {
        let isBoatsBoat = selection == .boats && OpenBoatDraft.mode(of: route) != nil
        openBoat.coverRoute = isBoatsBoat ? route : nil
        presentedRoute = route
    }

    /// The covering screen closed. A boat page closed on the phone drops its edits; one closed by an
    /// unfold keeps them for the pane.
    private func closedRoute() {
        refreshes += 1
        if openBoat.coverRoute != nil {
            if !isHandingBoatToPane {
                openBoat.closedOnPhone = openBoat.coverRoute
                openBoat.clear()
            }
            openBoat.coverRoute = nil
        }
        isHandingBoatToPane = false
    }

    /// Folding with a boat beside the Boats list opens it on the phone; unfolding closes that page
    /// so the pane takes it (`AdaptiveSplit`).
    private func setUpBoatHandOver() {
        openBoat.handToPhone = { route in
            guard selection == .boats, presentedRoute == nil else { return }
            present(route)
        }
        openBoat.handToPane = {
            guard openBoat.coverRoute != nil else { return }
            isHandingBoatToPane = true
            presentedRoute = nil
        }
    }

    /// Opens a tapped alert's post over whatever is showing (see `AlertRoutePresenter`).
    private func openPendingRoute() {
        guard let route = push.pendingRoute,
              AlertRoutePresenter.present(route, colorScheme: appearance.colorScheme) else { return }
        push.pendingRoute = nil
    }

    private var content: some View {
        ZStack {
            tab(.rowers) {
                AdaptiveSplit(kind: .coachRowers, listWidth: Tokens.Wide.narrowPaneWidth) {
                    CoachRowersView(reselects: reselects[.rowers, default: 0], refreshes: refreshes)
                }
            }
            tab(.workouts) {
                AdaptiveSplit(kind: .coachWorkouts, listWidth: Tokens.Wide.workoutsListWidth) {
                    CoachWorkoutsView(reselects: reselects[.workouts, default: 0], refreshes: refreshes)
                }
            }
            tab(.boats) {
                AdaptiveSplit(kind: .coachBoats, listWidth: Tokens.Wide.listPaneWidth) {
                    CoachBoatsView(reselects: reselects[.boats, default: 0], refreshes: refreshes)
                }
            }
            tab(.calendar) { CoachCalendarView(reselects: reselects[.calendar, default: 0], refreshes: refreshes) }
        }
        .ignoresSafeArea(.container, edges: .bottom)
    }

    private func tab(_ tab: CoachTab, @ViewBuilder content: () -> some View) -> some View {
        content()
            .opacity(selection == tab ? 1 : 0)
            .animation(nil, value: selection)
            .allowsHitTesting(selection == tab)
    }
}
