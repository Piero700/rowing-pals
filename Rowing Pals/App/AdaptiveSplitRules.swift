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
