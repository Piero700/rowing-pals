//
//  TurnRules.swift
//  Rowing Pals
//

import Foundation

/// How a workout rowed in turns on one erg is shared out: pieces go round the rowers in order.
/// Turning a review's segments into pieces is `TurnRules.pieces(in:)`, in Features/Capture.
nonisolated enum TurnRules {
    /// The owner of each piece: `rowers[i % rowers.count]`. Empty when there are no rowers.
    static func rotation(pieceCount: Int, rowers: [UUID]) -> [UUID] {
        guard !rowers.isEmpty, pieceCount > 0 else { return [] }
        return (0..<pieceCount).map { rowers[$0 % rowers.count] }
    }

    /// Each rower's pieces, in workout order. Rowers with no piece are left out; extra pieces or
    /// owners beyond the shorter list are ignored.
    static func byRower(_ pieces: [TurnPiece], owners: [UUID]) -> [UUID: [TurnPiece]] {
        var result: [UUID: [TurnPiece]] = [:]
        for (piece, owner) in zip(pieces, owners) {
            result[owner, default: []].append(piece)
        }
        return result
    }
}
