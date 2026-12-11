//
//  RouteHost.swift
//  Rowing Pals
//

import SwiftUI

/// Presents an `AppRoute` over the tabs and keeps a navigation stack for
/// everything reachable from it: profile → followers → another profile →
/// and so on. `App/` is the one layer allowed to know every feature, so this
/// is where routes become screens — features themselves only raise routes
/// (CLAUDE.md: no feature imports another feature).
struct RouteHost: View {
    let root: AppRoute

    @State private var path: [AppRoute] = []
    @Environment(\.dismiss) private var dismiss
    /// The tab bar's scroll-tracking state belongs to the tabs; a profile in
    /// here gets its own so scrolling it doesn't move a bar that isn't
    /// on screen.
    @State private var barVisibility = FloatingBarVisibility()
    /// Settings opens as a sheet, as from the rower's Profile (it has its own navigation stack).
    @State private var isShowingSettings = false

    var body: some View {
        NavigationStack(path: $path) {
            RouteColumn(route: root)
                // Swipe from the left edge to close this area, like going back (decision 61).
                .edgeSwipeToDismiss()
                // The workout screen draws its own back button over its photo.
                .toolbar(Self.drawsOwnChrome(root) ? .hidden : .visible, for: .navigationBar)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button {
                            dismiss()
                        } label: {
                            RPIconView(icon: .close)
                                .textStyle(Typography.rowTitle)
                        }
                        .accessibilityLabel("Close")
                    }
                }
                .navigationDestination(for: AppRoute.self) { route in
                    // The stack's own swipe takes a pushed screen back (decision 61); any
                    // `edgeSwipeToDismiss()` inside it sees it was pushed and stands aside.
                    RouteColumn(route: route)
                }
        }
        .tint(Tokens.Accent.brand)
        // A full-screen cover doesn't inherit the shell's width, so measure it again here.
        .measuresLayoutWidth()
        .environment(barVisibility)
        .environment(\.closeRoute, CloseRouteAction { dismiss() })
        .environment(\.navigate, NavigateAction { route in
            // Log belongs to the tab screens; it can't be pushed here.
            if route == .log { return }
            if case .logWorkout = route { return }
            if route == .settings {
                isShowingSettings = true
            } else {
                path.append(route)
            }
        })
        .sheet(isPresented: $isShowingSettings) {
            // A sheet doesn't inherit the width, so it measures its own.
            SettingsView().measuresLayoutWidth()
        }
    }

    /// Screens that lay themselves out in two panes when wide (decision 118); every other route is
    /// a single column that stays a readable width.
    static func hasWideLayout(_ route: AppRoute) -> Bool {
        switch route {
        case .post, .coachRower, .workoutResults, .notepad, .notebook, .sessionBoat, .savedBoat, .profile: true
        default: false
        }
    }

    /// The workout, rower profile and people screens draw their own v3 back button and title.
    static func drawsOwnChrome(_ route: AppRoute) -> Bool {
        switch route {
        case .post, .checkSplits, .profile, .people, .findClub, .clubHub, .createClub, .editClub, .manageClub,
             .coachProfile, .editProfile, .coachRower, .squads, .squadEdit, .pbHistory, .newWorkout, .workoutResults, .editWorkout, .notepad, .scanMonitor, .notebook, .notebookRower,
             .newWorkoutOn, .practice, .newPractice, .editPractice, .register, .attendanceTotals, .availability,
             .event, .newEvent, .editEvent, .waterSession, .newWaterSession, .sessionBoat, .savedBoat, .newAnnouncement, .editAnnouncement,
             .challenge, .newChallenge, .editChallenge, .ergEvent, .newErgEvent, .editErgEvent, .seasonWrapped: true
        default: false
        }
    }
}

/// A route's screen, held to a readable column when wide unless it has a wide layout of its own.
private struct RouteColumn: View {
    let route: AppRoute

    var body: some View {
        if RouteHost.hasWideLayout(route) {
            RouteDestination(route: route)
        } else {
            RouteDestination(route: route).readableColumn()
        }
    }
}
