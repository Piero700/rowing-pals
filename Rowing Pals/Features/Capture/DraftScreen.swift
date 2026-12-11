//
//  DraftScreen.swift
//  Rowing Pals
//

import Foundation

/// One screen of a piece's workout: its photo, the rows read off it and when the photo was taken,
/// kept apart so the screens can be put in order however they were added (`ScreenOrder`).
///
/// A post being edited loads as one screen holding every stored photo of the piece and the reps
/// as posted: the order was settled when it was posted.
struct DraftScreen: Identifiable, Equatable {
    let id = UUID()
    var photos: [DraftPhoto]
    /// Interval or split rows read off the screen, without the summary row.
    var rows: [MonitorRow]
    var takenAt: Date?
}
