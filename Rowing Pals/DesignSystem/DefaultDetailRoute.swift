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

/// Where a list screen leaves its "does this chosen route still exist" check for the
/// `AdaptiveSplit` around it. Set by `AdaptiveSplit`, written by `detailExists(_:)`.
@MainActor
final class DetailExistsStore {
    var check: ((AppRoute) -> Bool)?
}

private struct DetailExistsStoreKey: EnvironmentKey {
    static let defaultValue: DetailExistsStore? = nil
}

extension EnvironmentValues {
    var detailExistsStore: DetailExistsStore? {
        get { self[DetailExistsStoreKey.self] }
        set { self[DetailExistsStoreKey.self] = newValue }
    }
}

private struct DetailExistsModifier: ViewModifier {
    @Environment(\.detailExistsStore) private var store
    let check: (AppRoute) -> Bool

    func body(content: Content) -> some View {
        // Handing the latest check over is not a state change, so it never redraws anything.
        store?.check = check
        return content
    }
}

extension View {
    /// The route the detail pane shows until the rower chooses one (nil: the empty pane).
    func defaultDetail(_ route: AppRoute?) -> some View {
        preference(key: DefaultDetailKey.self, value: route)
    }

    /// Tells the detail pane whether a chosen route is still there (the post was deleted, the
    /// practice moved off the list), so it falls back to the default detail instead of a dead screen.
    func detailExists(_ check: @escaping (AppRoute) -> Bool) -> some View {
        modifier(DetailExistsModifier(check: check))
    }
}
