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

    /// The reps of an interval piece from its three stored arrays, but only when every rep is there
    /// (user, 2026-12-11: "the app should not attempt to fill in splits that are not there"); else
    /// none, and the post shows the piece's summary only. The split is worked out from each rep's
    /// time and metres (the monitor's own isn't stored per rep).
    ///
    /// Every rep is there when their metres add up to the piece's (`pieceDistanceM`), or their times
    /// to its time (`pieceTimeMs`, within the monitor's 0.1 s a rep). Posts made before the cap at
    /// posting could hold extra rows: when most reps share one distance that divides the total (a
    /// 10 × 500m of 5000m), repeats and rows past the count are dropped first. Without either total
    /// (older callers) the reps are shown as stored.
    static func make(isInterval: Bool?, timesMs: [Int]?, distancesM: [Int]?, rates: [Int]?,
                     pieceDistanceM: Int? = nil, pieceTimeMs: Int? = nil) -> [FeedRep] {
        guard isInterval == true, let timesMs, let distancesM else { return [] }
        if timesMs.contains(where: { $0 <= 0 }) || distancesM.contains(where: { $0 <= 0 }) || timesMs.count != distancesM.count {
            // A rep without its time or metres: not every rep is there.
            if pieceDistanceM != nil || pieceTimeMs != nil { return [] }
        }
        let all: [FeedRep] = zip(timesMs, distancesM).enumerated().compactMap { index, pair in
            let (time, metres) = pair
            guard time > 0, metres > 0 else { return nil }
            let split = Int((Double(time) * 500 / Double(metres)).rounded())
            let rate = rates.flatMap { $0.indices.contains(index) ? $0[index] : nil }.flatMap { $0 > 0 ? $0 : nil }
            return FeedRep(number: index + 1, timeMs: time, distanceM: metres, splitMs: split, rate: rate)
        }
        guard pieceDistanceM != nil || pieceTimeMs != nil else { return all }
        var shown = all
        if let pieceDistanceM, let plan = repPlan(all, pieceDistanceM: pieceDistanceM), all.count > plan.count {
            let matching = all.filter { $0.distanceM == plan.repDistanceM }
            var seen = Set<[Int]>()
            let kept = matching.filter { seen.insert([$0.distanceM, $0.timeMs]).inserted }
            shown = Array(kept.prefix(plan.count)).enumerated().map {
                FeedRep(number: $0 + 1, timeMs: $1.timeMs, distanceM: $1.distanceM, splitMs: $1.splitMs, rate: $1.rate)
            }
        }
        return isComplete(shown, pieceDistanceM: pieceDistanceM, pieceTimeMs: pieceTimeMs) ? shown : []
    }

    /// Whether these reps are the whole piece: their metres add up to its metres, or their times to
    /// its time within 0.1 s a rep.
    static func isComplete(_ reps: [FeedRep], pieceDistanceM: Int?, pieceTimeMs: Int?) -> Bool {
        guard !reps.isEmpty else { return false }
        let metres = reps.reduce(0) { $0 + $1.distanceM }
        let time = reps.reduce(0) { $0 + $1.timeMs }
        if let pieceDistanceM, pieceDistanceM > 0, metres == pieceDistanceM { return true }
        if let pieceTimeMs, pieceTimeMs > 0, abs(time - pieceTimeMs) <= 100 * reps.count { return true }
        return false
    }

    /// How many reps a fixed-distance interval piece has, worked out from its total: 5000m of
    /// 500m reps is 10. Nil for timed or mixed reps, where most reps don't share one distance.
    static func repPlan(_ reps: [FeedRep], pieceDistanceM: Int) -> (repDistanceM: Int, count: Int)? {
        let counts = Dictionary(grouping: reps, by: \.distanceM).mapValues(\.count)
        guard let (distance, shared) = counts.max(by: { $0.value < $1.value || ($0.value == $1.value && $0.key > $1.key) }),
              shared * 2 > reps.count, distance > 0, pieceDistanceM % distance == 0
        else { return nil }
        let count = pieceDistanceM / distance
        return count > 1 ? (distance, count) : nil
    }

    /// The fastest rep: the lowest split, the earliest on a tie.
    static func fastest(in reps: [FeedRep]) -> FeedRep? {
        reps.reduce(nil) { best, rep in
            guard let best else { return rep }
            return rep.splitMs < best.splitMs ? rep : best
        }
    }
}
