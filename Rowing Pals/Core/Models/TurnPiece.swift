//
//  TurnPiece.swift
//  Rowing Pals
//

import Foundation

/// One piece of a workout rowed in turns: a single rep of an interval segment, or a whole
/// continuous segment. It is what gets handed to one rower.
nonisolated struct TurnPiece: Equatable, Identifiable {
    /// Position in the workout, 0-based.
    let id: Int
    let distanceM: Int
    let timeMs: Int
    /// Strokes per minute, nil when the monitor's rate wasn't read.
    let rate: Int?
    let segmentId: UUID
    /// The rep's place in its interval segment; nil for a continuous piece.
    let repIndex: Int?

    /// Pace per 500 m, rounded to the millisecond as posts store it; 0 without metres.
    var splitMs: Int { distanceM > 0 ? Int((Double(timeMs) * 500 / Double(distanceM)).rounded()) : 0 }

    /// Which piece this is, however the pieces around it change.
    var key: TurnPieceKey { TurnPieceKey(segmentId: segmentId, repIndex: repIndex) }
}
