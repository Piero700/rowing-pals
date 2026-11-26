//
//  TurnsPostService.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Posts a workout rowed in turns for every rower at once (decision 112). The database's
/// `post_turns_session` checks that the signed-in rower is the poster and may post for each of the
/// others, then writes every session in one transaction, or nothing
/// (docs/migrations/2026-11-26-rowing-in-turns.sql).
enum TurnsPostService {
    /// The new sessions' ids, in the payload's rower order. The poster's is the payload's `group`.
    static func post(_ payload: TurnsPostPayload) async throws -> [UUID] {
        try await SupabaseService.shared
            .rpc("post_turns_session", params: ["p": payload])
            .execute()
            .value
    }

    /// Check your splits: the rower a post was made for replaces its reps with their own corrected
    /// ones. Only on a post someone else made for you; the database refuses anything else.
    static func correct(_ correction: TurnsCorrection) async throws {
        try await SupabaseService.shared
            .rpc("correct_turns_session", params: correction)
            .execute()
        NotificationCenter.default.post(name: .sessionCorrected, object: correction.sessionId)
    }
}
