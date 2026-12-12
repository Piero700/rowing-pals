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
}
