//
//  TurnPartner.swift
//  Rowing Pals
//

import Foundation

/// Someone who can share an erg in turns with the poster: a clubmate who rows, or a rower the
/// poster follows.
nonisolated struct TurnPartner: Identifiable, Hashable {
    let id: UUID
    let displayName: String
}
