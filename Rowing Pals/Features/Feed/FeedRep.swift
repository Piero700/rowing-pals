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
    ///
    /// `pieceDistanceM` is the piece's total. When most reps share one distance that divides it (a
    /// 10 × 500m of 5000m), only reps of that distance are shown and never more than the total
    /// allows: posts made before the cap at posting (user, 2026-12-11) could hold extra rows.
    static func make(isInterval: Bool?, timesMs: [Int]?, distancesM: [Int]?, rates: [Int]?,
                     pieceDistanceM: Int? = nil) -> [FeedRep] {
        guard isInterval == true, let timesMs, let distancesM else { return [] }
        let all: [FeedRep] = zip(timesMs, distancesM).enumerated().compactMap { index, pair in
            let (time, metres) = pair
            guard time > 0, metres > 0 else { return nil }
            let split = Int((Double(time) * 500 / Double(metres)).rounded())
            let rate = rates.flatMap { $0.indices.contains(index) ? $0[index] : nil }.flatMap { $0 > 0 ? $0 : nil }
            return FeedRep(number: index + 1, timeMs: time, distanceM: metres, splitMs: split, rate: rate)
        }
        guard let pieceDistanceM, let plan = repPlan(all, pieceDistanceM: pieceDistanceM) else { return all }
        let matching = all.filter { $0.distanceM == plan.repDistanceM }
        // More rows than reps: a screen read twice. Drop the repeats before cutting to the count.
        var seen = Set<[Int]>()
        let kept = matching.count > plan.count ? matching.filter { seen.insert([$0.distanceM, $0.timeMs]).inserted } : matching
        let shown = Array(kept.prefix(plan.count))
        // Rows only cut from the end keep their numbers (a gap still shows where a rep didn't read);
        // once rows from the middle are dropped, the reps are numbered afresh.
        if kept.count == all.count { return shown }
        return shown.enumerated().map {
            FeedRep(number: $0 + 1, timeMs: $1.timeMs, distanceM: $1.distanceM, splitMs: $1.splitMs, rate: $1.rate)
        }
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

    /// "8 of 10 reps were on the photo" when the piece's total says there were more reps than its
    /// photos showed; nil when they're all there or the count can't be worked out.
    static func missingRepsNote(_ reps: [FeedRep], pieceDistanceM: Int) -> String? {
        guard let plan = repPlan(reps, pieceDistanceM: pieceDistanceM), reps.count < plan.count else { return nil }
        return "\(reps.count) of \(plan.count) reps were on the photo"
    }

    /// The fastest rep: the lowest split, the earliest on a tie.
    static func fastest(in reps: [FeedRep]) -> FeedRep? {
        reps.reduce(nil) { best, rep in
            guard let best else { return rep }
            return rep.splitMs < best.splitMs ? rep : best
        }
    }
}
