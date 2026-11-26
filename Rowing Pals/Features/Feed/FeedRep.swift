//
//  FeedRep.swift
//  Rowing Pals
//

import Foundation

/// One rep of an interval piece, as the feed and the post show it.
struct FeedRep: Identifiable, Equatable {
    let number: Int
    let timeMs: Int
    let distanceM: Int
    let splitMs: Int
    /// Nil when the post was made before rates were stored, or the rate was unread (0).
    let rate: Int?

    var id: Int { number }

    /// The reps of an interval piece from its three stored arrays. A rep with no time or no metres
    /// is left out; the split is worked out from the two (the monitor's own isn't stored per rep).
    static func make(isInterval: Bool?, timesMs: [Int]?, distancesM: [Int]?, rates: [Int]?) -> [FeedRep] {
        guard isInterval == true, let timesMs, let distancesM else { return [] }
        return zip(timesMs, distancesM).enumerated().compactMap { index, pair in
            let (time, metres) = pair
            guard time > 0, metres > 0 else { return nil }
            let split = Int((Double(time) * 500 / Double(metres)).rounded())
            let rate = rates.flatMap { $0.indices.contains(index) ? $0[index] : nil }.flatMap { $0 > 0 ? $0 : nil }
            return FeedRep(number: index + 1, timeMs: time, distanceM: metres, splitMs: split, rate: rate)
        }
    }

    /// The fastest rep: the lowest split, the earliest on a tie.
    static func fastest(in reps: [FeedRep]) -> FeedRep? {
        reps.reduce(nil) { best, rep in
            guard let best else { return rep }
            return rep.splitMs < best.splitMs ? rep : best
        }
    }
}
