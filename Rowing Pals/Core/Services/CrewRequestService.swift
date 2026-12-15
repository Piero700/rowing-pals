//
//  CrewRequestService.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Asking for a crew (decision 131; docs/migrations/2026-12-15-attendance-and-crews.sql). Only the
/// club's coaches ask; a rower reads the requests they're in.
enum CrewRequestService {
    private static let columns = "id, practice_id, boat_type, asked_at, crew_request_rowers(user_id)"

    /// The requests for these sessions, newest first. Throws before the migration has run.
    static func requests(forPractices ids: [UUID]) async throws -> [CrewRequest] {
        guard !ids.isEmpty else { return [] }
        return try await SupabaseService.shared
            .from("crew_requests").select(columns).in("practice_id", values: ids)
            .order("asked_at", ascending: false).execute().value
    }

    /// The newest request for this session that asks `userId`; nil for none.
    static func latest(forPractice id: UUID, asking userId: UUID) async throws -> CrewRequest? {
        try await requests(forPractices: [id]).first { $0.rowerIds.contains(userId) }
    }

    static func ask(practiceId: UUID, boatType: BoatType, rowerIds: [UUID]) async throws {
        struct Params: Encodable {
            let p_practice: UUID
            let p_boat_type: String
            let p_rowers: [UUID]
        }
        try await SupabaseService.shared
            .rpc("ask_for_crew", params: Params(p_practice: practiceId, p_boat_type: boatType.rawValue, p_rowers: rowerIds))
            .execute()
    }
}
