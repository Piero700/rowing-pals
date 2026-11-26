//
//  TurnRules+DraftSegment.swift
//  Rowing Pals
//

import Foundation

extension TurnRules {
    /// Every posted rep of each interval segment, and each continuous segment as one piece, in
    /// segment order. An interval segment whose reps weren't read is one piece of its totals.
    /// Warm-up and cool-down segments are left out (posting in turns is blocked while one is there).
    static func pieces(in segments: [DraftSegment]) -> [TurnPiece] {
        var result: [TurnPiece] = []
        for segment in segments where !isWarmupOrCooldown(segment) {
            if segment.isInterval && !segment.postedReps.isEmpty {
                let rates = segment.postedRepRates
                for (index, rep) in segment.postedReps.enumerated() {
                    let rate = rates[index]
                    result.append(TurnPiece(
                        id: result.count, distanceM: rep.distanceM, timeMs: rep.timeMs,
                        rate: rate > 0 ? rate : nil, segmentId: segment.id, repIndex: index))
                }
            } else {
                let rate = Int(segment.rate.rounded())
                result.append(TurnPiece(
                    id: result.count, distanceM: segment.distanceM, timeMs: segment.timeMs,
                    rate: rate > 0 ? rate : nil, segmentId: segment.id, repIndex: nil))
            }
        }
        return result
    }

    static func isWarmupOrCooldown(_ segment: DraftSegment) -> Bool {
        segment.label == .warmup || segment.label == .cooldown
    }
}
