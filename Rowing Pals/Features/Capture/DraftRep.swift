//
//  DraftRep.swift
//  Rowing Pals
//

import Foundation

/// One rep of an interval piece on Review, as read or as the rower corrected it.
struct DraftRep: Equatable {
    var distanceM: Int
    var timeMs: Int
    /// `0` where the monitor's rate didn't read.
    var rate: Int

    /// The rep's split per 500m, worked out from its metres and time; 0 until both are known.
    var splitMs: Int {
        guard distanceM > 0, timeMs > 0 else { return 0 }
        return Int((Double(timeMs) * 500 / Double(distanceM)).rounded())
    }
}
