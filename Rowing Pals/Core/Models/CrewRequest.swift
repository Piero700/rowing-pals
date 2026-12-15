//
//  CrewRequest.swift
//  Rowing Pals
//

import Foundation

/// A coach asking chosen rowers for a crew in one session (decision 131): "We want to send out an 8".
/// The answers are the session's own Available or Can't. Mirrors `crew_requests` with its
/// `crew_request_rowers`; a rower reads only their own row of those.
nonisolated struct CrewRequest: Decodable, Identifiable, Equatable {
    let id: UUID
    let practiceId: UUID
    let boatType: BoatType
    let askedAt: Date
    let rowerIds: [UUID]

    private struct RowerRow: Decodable {
        let userId: UUID
        enum CodingKeys: String, CodingKey { case userId = "user_id" }
    }

    enum CodingKeys: String, CodingKey {
        case id
        case practiceId = "practice_id"
        case boatType = "boat_type"
        case askedAt = "asked_at"
        case rowers = "crew_request_rowers"
    }

    init(id: UUID, practiceId: UUID, boatType: BoatType, askedAt: Date, rowerIds: [UUID]) {
        self.id = id
        self.practiceId = practiceId
        self.boatType = boatType
        self.askedAt = askedAt
        self.rowerIds = rowerIds
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(UUID.self, forKey: .id)
        practiceId = try c.decode(UUID.self, forKey: .practiceId)
        boatType = try c.decode(BoatType.self, forKey: .boatType)
        askedAt = try c.decode(Date.self, forKey: .askedAt)
        rowerIds = try c.decodeIfPresent([RowerRow].self, forKey: .rowers)?.map(\.userId) ?? []
    }
}
