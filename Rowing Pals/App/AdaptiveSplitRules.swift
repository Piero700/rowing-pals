//
//  AdaptiveSplitRules.swift
//  Rowing Pals
//

import Foundation

/// The decisions a wide two-pane screen makes, kept apart from the views so they can be tested.
enum AdaptiveSplitRules {
    /// Whether `route` opens in the detail pane of this kind of split. Every other route passes
    /// through to the shell, which opens it over the window as it does when folded.
    static func capturesInDetail(_ route: AppRoute, kind: SplitKind) -> Bool {
        switch (kind, route) {
        case (.feed, .post):
            true
        case (.rowerCalendar, .practice), (.rowerCalendar, .event), (.rowerCalendar, .rowerWaterSession):
            true
        case (.coachRowers, .coachRower):
            true
        case (.coachWorkouts, .workoutResults), (.coachWorkouts, .notepad), (.coachWorkouts, .notebook):
            true
        // An existing boat opens beside the boats list; a new one opens over the window, as on the phone.
        case (.coachBoats, .sessionBoat(_, .some)), (.coachBoats, .savedBoat(.some)):
            true
        default:
            false
        }
    }

    /// Folding the iPhone Duo: the boat beside the Boats list goes onto the phone's stack, with its
    /// unsaved edits (decision 118). nil for every other split and when no boat is shown.
    static func handsToPhone(_ shown: AppRoute?, kind: SplitKind) -> AppRoute? {
        guard let shown, kind == .coachBoats, capturesInDetail(shown, kind: kind) else { return nil }
        return shown
    }

    /// Unfolding: the boat the phone has open over the Boats tab moves into the pane beside the list.
    static func takesFromPhone(_ coverRoute: AppRoute?, kind: SplitKind) -> AppRoute? {
        handsToPhone(coverRoute, kind: kind)
    }

    /// Closing the Boats pane's boat (saved or deleted) drops its draft, so it reloads when reopened.
    static func closingPaneDropsDraft(kind: SplitKind) -> Bool {
        kind == .coachBoats
    }

    /// The pane's choice on unfolding: a boat the coach closed with Back on the phone is let go.
    static func selection(_ selected: AppRoute?, afterPhoneClosed closed: AppRoute?) -> AppRoute? {
        guard let closed, selected == closed else { return selected }
        return nil
    }

    /// What the detail pane shows: the chosen route while it still exists, otherwise the
    /// screen's default detail (nil when there is none, which shows the empty pane).
    static func shownDetail(selected: AppRoute?, fallback: AppRoute?, stillExists: (AppRoute) -> Bool) -> AppRoute? {
        if let selected, stillExists(selected) { return selected }
        return fallback
    }

    /// The same, from the set of routes the list says still exist (nil: it doesn't say, keep the choice).
    static func shownDetail(selected: AppRoute?, fallback: AppRoute?, live: Set<AppRoute>?) -> AppRoute? {
        shownDetail(selected: selected, fallback: fallback, stillExists: { live?.contains($0) ?? true })
    }
}
