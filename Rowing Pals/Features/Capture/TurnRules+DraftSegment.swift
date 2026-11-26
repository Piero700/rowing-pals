//
//  TurnRules+DraftSegment.swift
//  Rowing Pals
//

import Foundation

extension TurnRules {
    /// Every posted rep of each interval segment, and each continuous segment as one piece, in
    /// segment order. Warm-up and cool-down segments are left out.
    static func pieces(in segments: [DraftSegment]) -> [TurnPiece] {
        var result: [TurnPiece] = []
        for segment in segments where segment.label != .warmup && segment.label != .cooldown {
            if segment.isInterval {
                let rates = segment.postedRepRates
                for (index, rep) in segment.postedReps.enumerated() {
                    let rate = index < rates.count ? rates[index] : 0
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
}
