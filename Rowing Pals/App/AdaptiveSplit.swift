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
    /// Bumped when the Boats pane closes its boat, so the page is built again from a fresh draft.
    @State private var paneOpenings = 0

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
                SplitDetailPane(route: shown, opening: paneOpenings, sharesBoat: kind == .coachBoats,
                                empty: kind.emptyDetail) { closePane() }
            }
        }
        // The screen's ground behind both panes and the gap between them, never black.
        .background(Tokens.Base.ground)
        .onChange(of: isWide) { _, wide in handOverBoat(toWide: wide) }
    }

    /// Folding hands the open boat to the phone's page; unfolding takes the phone's page back
    /// beside the list. The same view model goes both ways, so unsaved edits stay.
    private func handOverBoat(toWide wide: Bool) {
        guard let openBoat else { return }
        if wide {
            // A boat closed with Back on the phone isn't shown again beside the list.
            selected = AdaptiveSplitRules.selection(selected, afterPhoneClosed: openBoat.closedOnPhone)
            openBoat.closedOnPhone = nil
            if let route = AdaptiveSplitRules.takesFromPhone(openBoat.coverRoute, kind: kind) {
                selected = route
                openBoat.handToPane()
            }
        } else if let route = AdaptiveSplitRules.handsToPhone(shown, kind: kind) {
            openBoat.handToPhone(route)
        }
    }

    /// The pane's screen closed itself (a boat saved or deleted). In Boats the open boat's draft goes
    /// too, and the page is built again, so reopening it loads the boat afresh.
    private func closePane() {
        selected = nil
        if AdaptiveSplitRules.closingPaneDropsDraft(kind: kind) {
            openBoat?.clear()
            paneOpenings += 1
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
    /// Changes when the pane must start again on the same route.
    let opening: Int
    /// The Boats pane: its boat page uses the shell's open boat, so a fold keeps the edits.
    let sharesBoat: Bool
    /// What the pane says when nothing is chosen.
    let empty: (fact: String, hint: String)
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
                GuidedText(empty.fact, hint: empty.hint)
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Tokens.Spacing.screen)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Tokens.Base.ground)
                    .toolbar(.hidden, for: .navigationBar)
            }
        }
        // A new choice starts a fresh stack rather than pushing onto the last one.
        .id(route)
        .id(opening)
        .background(Tokens.Base.ground)
        .tint(Tokens.Accent.brand)
        .environment(barVisibility)
        .environment(\.isDetailPane, true)
        .environment(\.sharedBoatRoute, sharesBoat ? route : nil)
        .environment(\.closeRoute, CloseRouteAction(onClose))
    }
}
