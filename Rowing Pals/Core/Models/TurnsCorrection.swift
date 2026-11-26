//
//  TurnsCorrection.swift
//  Rowing Pals
//

import Foundation

/// A rower's corrected reps on a post someone else made for them (Check your splits, decision 112):
/// what `correct_turns_session` takes. A continuous piece is one rep. The database checks the
/// numbers, works the totals and split out again, and replaces the post's test results with
/// `results` once it has checked each one against these reps
/// (docs/migrations/2026-11-26-rowing-in-turns.sql).
nonisolated struct TurnsCorrection: Encodable, Equatable {
    let sessionId: UUID
    let repTimesMs: [Int]
    let repDistancesM: [Int]
    /// `0` where a rep's rate wasn't read.
    let repRates: [Int]
    let results: [TurnsPostPayload.Result]

    enum CodingKeys: String, CodingKey {
        case sessionId = "p_session"
        case repTimesMs = "p_rep_times_ms"
        case repDistancesM = "p_rep_distances_m"
        case repRates = "p_rep_rates"
        case results = "p_results"
    }
}
