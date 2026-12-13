//
//  DeclaredBest.swift
//  Rowing Pals
//

import Foundation

/// A best the rower typed in (decision 64): a distance and the time they'd do it in, from
/// "2k in 6:40" or "20 minutes, 5,400m". Mirrors `declared_bests`. Gives the Pace Engine a
/// starting point; never a test result, a PB or a leaderboard row.
nonisolated struct DeclaredBest: Codable, Identifiable, Equatable, Sendable {
    var id: UUID
    var distanceM: Int
    var timeMs: Int
    /// "yyyy-MM-dd": the day it was entered, which the engine treats as the day it was rowed.
    var setOn: String
    var userId: UUID?
    /// The coach who typed it in from the web (coach web app spec 2.17). Set only by the database,
    /// so it is read here and never sent; missing from the response before the migration has run.
    var enteredBy: UUID?

    enum CodingKeys: String, CodingKey {
        case id
        case distanceM = "distance_m"
        case timeMs = "time_ms"
        case setOn = "set_on"
        case userId = "user_id"
        case enteredBy = "entered_by"
    }

    init(id: UUID, distanceM: Int, timeMs: Int, setOn: String, userId: UUID? = nil, enteredBy: UUID? = nil) {
        self.id = id
        self.distanceM = distanceM
        self.timeMs = timeMs
        self.setOn = setOn
        self.userId = userId
        self.enteredBy = enteredBy
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(UUID.self, forKey: .id)
        distanceM = try c.decode(Int.self, forKey: .distanceM)
        timeMs = try c.decode(Int.self, forKey: .timeMs)
        setOn = try c.decode(String.self, forKey: .setOn)
        userId = try c.decodeIfPresent(UUID.self, forKey: .userId)
        enteredBy = try c.decodeIfPresent(UUID.self, forKey: .enteredBy)
    }

    /// `entered_by` is left out: a trigger keeps it across the rower's save.
    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(distanceM, forKey: .distanceM)
        try c.encode(timeMs, forKey: .timeMs)
        try c.encode(setOn, forKey: .setOn)
        try c.encodeIfPresent(userId, forKey: .userId)
    }

    var splitMs: Int {
        distanceM > 0 ? Int((Double(timeMs) / (Double(distanceM) / 500)).rounded()) : 0
    }
}
