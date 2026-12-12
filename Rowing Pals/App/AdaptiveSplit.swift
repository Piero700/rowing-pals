//
//  AdaptiveSplit.swift
//  Rowing Pals
//

import SwiftUI

/// A list with a detail pane beside it when the window is wide (the unfolded iPhone Duo,
/// decision 118), and just the list when it is compact, exactly as before.
///
/// Wide: routes the screen's `SplitKind` captures open in the detail pane; every other route goes
/// to the shell's `navigate` and opens over the window as usual. The chosen route lives here, so it
/// survives folding and unfolding, and the list keeps its place because it is the same view in both layouts.
struct AdaptiveSplit<List: View>: View {
    let kind: SplitKind
    let listWidth: CGFloat
    private let list: List

    @Environment(\.layoutWidth) private var layoutWidth
    @Environment(\.navigate) private var parentNavigate
    /// The coach's open boat, handed between the pane and the phone's page on a fold (decision 118).
    @Environment(\.openBoatDraft) private var openBoat
    @State private var selected: AppRoute?
    @State private var defaultRoute: AppRoute?
    @State private var liveRoutes: Set<AppRoute>?

    init(kind: SplitKind, listWidth: CGFloat, @ViewBuilder list: () -> List) {
        self.kind = kind
        self.listWidth = listWidth
        self.list = list()
    }

    private var isWide: Bool { layoutWidth == .wide }

    /// What the detail pane shows now.
    private var shown: AppRoute? {
        AdaptiveSplitRules.shownDetail(selected: selected, fallback: defaultRoute, live: liveRoutes)
    }

    var body: some View {
        // The same layout container's children in both cases, so the list keeps its identity (and
        // its scroll position) across a fold. Compact lays out the list alone, as a bare view would.
        let layout = isWide
            ? AnyLayout(HStackLayout(spacing: Tokens.Wide.paneGap))
            : AnyLayout(ZStackLayout())
        layout {
            list
                .frame(width: isWide ? listWidth : nil)
                .environment(\.navigate, isWide ? selectingNavigate : parentNavigate)
                .environment(\.selectedDetailRoute, isWide ? shown : nil)
                .onPreferenceChange(DefaultDetailKey.self) { defaultRoute = $0 }
                .onPreferenceChange(LiveDetailRoutesKey.self) { liveRoutes = $0 }
            if isWide {
                SplitDetailPane(route: shown, sharesBoat: kind == .coachBoats) { selected = nil }
            }
        }
        .onChange(of: isWide) { _, wide in handOverBoat(toWide: wide) }
    }

    /// Folding hands the open boat to the phone's page; unfolding takes the phone's page back
    /// beside the list. The same view model goes both ways, so unsaved edits stay.
    private func handOverBoat(toWide wide: Bool) {
        guard let openBoat else { return }
        if wide {
            if let route = AdaptiveSplitRules.takesFromPhone(openBoat.coverRoute, kind: kind) {
                selected = route
                openBoat.handToPane()
            }
        } else if let route = AdaptiveSplitRules.handsToPhone(shown, kind: kind) {
            openBoat.handToPhone(route)
        }
    }

    /// Routes this screen keeps beside its list are selected; the rest go to the shell.
    private var selectingNavigate: NavigateAction {
        NavigateAction { route in
            if AdaptiveSplitRules.capturesInDetail(route, kind: kind) {
                selected = route
            } else {
                parentNavigate(route)
            }
        }
    }
}

/// The detail pane: its own navigation stack around the chosen route, or an empty note.
/// It sees the shell's `navigate`, so anything opened from inside it goes over the window.
private struct SplitDetailPane: View {
    let route: AppRoute?
    /// The Boats pane: its boat page uses the shell's open boat, so a fold keeps the edits.
    let sharesBoat: Bool
    let onClose: () -> Void

    /// A profile scrolling in here must not move the tab bar, as in `RouteHost`.
    @State private var barVisibility = FloatingBarVisibility()

    var body: some View {
        NavigationStack {
            if let route {
                RouteDestination(route: route)
                    .toolbar(RouteHost.drawsOwnChrome(route) ? .hidden : .visible, for: .navigationBar)
                    .navigationDestination(for: AppRoute.self) { pushed in
                        RouteDestination(route: pushed)
                    }
            } else {
                Text("Choose one from the list.")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .toolbar(.hidden, for: .navigationBar)
            }
        }
        // A new choice starts a fresh stack rather than pushing onto the last one.
        .id(route)
        .tint(Tokens.Accent.brand)
        .environment(barVisibility)
        .environment(\.isDetailPane, true)
        .environment(\.sharedBoatRoute, sharesBoat ? route : nil)
        .environment(\.closeRoute, CloseRouteAction(onClose))
    }
}
