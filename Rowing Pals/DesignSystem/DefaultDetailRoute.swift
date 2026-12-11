//
//  DefaultDetailRoute.swift
//  Rowing Pals
//

import SwiftUI

/// The route a wide two-pane screen shows in its detail pane before anything is chosen
/// (the newest post, today's practice…). A list screen sets it with `defaultDetail(_:)`;
/// `AdaptiveSplit` reads it.
struct DefaultDetailKey: PreferenceKey {
    static let defaultValue: AppRoute? = nil

    static func reduce(value: inout AppRoute?, nextValue: () -> AppRoute?) {
        value = nextValue() ?? value
    }
}

/// The routes a list screen still has (the posts on the feed, the practices on the calendar). The
/// detail pane falls back to the default detail when its chosen route is not among them. nil, the
/// default, means the list does not say, so nothing is filtered.
struct LiveDetailRoutesKey: PreferenceKey {
    static let defaultValue: Set<AppRoute>? = nil

    static func reduce(value: inout Set<AppRoute>?, nextValue: () -> Set<AppRoute>?) {
        value = nextValue() ?? value
    }
}

extension View {
    /// The route the detail pane shows until the rower chooses one (nil: the empty pane).
    func defaultDetail(_ route: AppRoute?) -> some View {
        preference(key: DefaultDetailKey.self, value: route)
    }

    /// Tells the detail pane which routes still exist (the post was deleted, the practice moved
    /// off the list), so it falls back to the default detail instead of showing a dead screen.
    func liveDetailRoutes(_ routes: Set<AppRoute>) -> some View {
        preference(key: LiveDetailRoutesKey.self, value: routes)
    }
}
