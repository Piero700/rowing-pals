//
//  SplitKind.swift
//  Rowing Pals
//

import Foundation

/// Which two-pane screen an `AdaptiveSplit` is: it decides which routes open in the detail
/// pane beside the list instead of over the whole window (decision 118).
enum SplitKind {
    case feed
    case rowerCalendar
    case coachRowers
    case coachWorkouts
    case coachBoats

    /// The detail pane's empty state, in the app's empty-state style: the fact always, the hint while
    /// helper text is on (decision 98).
    var emptyDetail: (fact: String, hint: String) {
        switch self {
        case .feed: ("No post open.", "Tap a post in the list to open it here.")
        case .rowerCalendar: ("Nothing coming up.", "When your coaches add a practice, it opens here.")
        case .coachRowers: ("No rower chosen.", "Tap a rower in the list to see their page here.")
        case .coachWorkouts: ("No workout chosen.", "Tap a workout in the list to see its results here.")
        case .coachBoats: ("No boat chosen.", "Tap a boat in the list to crew it here.")
        }
    }
}
