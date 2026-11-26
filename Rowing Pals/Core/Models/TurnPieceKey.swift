//
//  TurnPieceKey.swift
//  Rowing Pals
//

import Foundation

/// A piece's lasting identity while rowing in turns: the segment it came from and its rep there
/// (nil for a continuous piece). Unlike `TurnPiece.id`, it doesn't shift when a segment before it
/// is joined, removed or added, so a moved piece stays with its rower.
nonisolated struct TurnPieceKey: Hashable {
    let segmentId: UUID
    let repIndex: Int?
}
