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
                SplitDetailPane(route: shown) { selected = nil }
            }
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
        .environment(\.closeRoute, CloseRouteAction(onClose))
    }
}
