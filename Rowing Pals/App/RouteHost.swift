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
    /// The share picture opens as a sheet too (decision 110).
    @State private var shareRoute: AppRoute?
    /// The post being edited (decision 119), shown over this area.
    @State private var editingPost: EditingPost?

    private struct EditingPost: Identifiable {
        let id: UUID
    }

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
        // Inside the measurer below, so the sheet is given the window's width, not its own.
        .settingsSheet(isPresented: $isShowingSettings)
        // A full-screen cover doesn't inherit the shell's width, so measure it again here.
        .measuresLayoutWidth()
        .measuresTabBarPlacement()
        .environment(barVisibility)
        .environment(\.closeRoute, CloseRouteAction { dismiss() })
        .environment(\.navigate, NavigateAction { route in
            // Log belongs to the tab screens; it can't be pushed here.
            if route == .log { return }
            if case .logWorkout = route { return }
            if route == .settings {
                isShowingSettings = true
            } else if case .editPost(let sessionId) = route {
                editingPost = EditingPost(id: sessionId)
            } else if route.isShareSheet {
                shareRoute = route
            } else {
                path.append(route)
            }
        })
        .fullScreenCover(item: $editingPost) { post in
            ReviewSheetView(editingSessionId: post.id) { editingPost = nil }
                .measuresLayoutWidth()
                .measuresTabBarPlacement()
        }
        .sheet(item: $shareRoute) { route in
            ShareRouteSheet(route: route)
        }
    }

    /// Screens that use the whole wide window themselves (decision 118): a post with its photos beside the
    /// text, the rower page and Profile in two columns, the Notebook with its wider columns. Every other
    /// route, Workouts' results and notepad included, is the phone's single column, kept a readable width.
    static func hasWideLayout(_ route: AppRoute) -> Bool {
        switch route {
        case .post, .coachRower, .profile, .notebook: true
        default: false
        }
    }

    /// The camera screens fill the window whatever its width.
    static func isFullBleed(_ route: AppRoute) -> Bool {
        switch route {
        case .log, .logWorkout, .scanMonitor: true
        default: false
        }
    }

    /// The workout, rower profile and people screens draw their own v3 back button and title.
    static func drawsOwnChrome(_ route: AppRoute) -> Bool {
        switch route {
        case .post, .checkSplits, .editPost, .profile, .people, .findClub, .clubHub, .createClub, .editClub, .manageClub,
             .coachProfile, .editProfile, .coachRower, .squads, .squadEdit, .pbHistory, .newWorkout, .workoutResults, .editWorkout, .notepad, .scanMonitor, .notebook, .notebookRower,
             .newWorkoutOn, .practice, .newPractice, .newPlannedPractice, .editPractice, .register, .attendanceTotals, .availability,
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
        RouteDestination(route: route)
            .readableColumn(isEnabled: !RouteHost.hasWideLayout(route) && !RouteHost.isFullBleed(route))
    }
}
