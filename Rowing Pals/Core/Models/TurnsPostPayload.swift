//
//  TurnsPostPayload.swift
//  Rowing Pals
//

import Foundation

/// One upload of a workout rowed in turns on one erg (decision 112): what `post_turns_session`
/// writes, one entry per rower who rowed at least one piece. The database checks who may be posted
/// for, works out each rower's PBs and writes every row in one transaction
/// (docs/migrations/2026-11-26-rowing-in-turns.sql). The poster's own session id is `group`.
nonisolated struct TurnsPostPayload: Encodable, Equatable {
    /// One rower's single segment: every piece they rowed, as reps when any was a rep.
    struct Segment: Encodable, Equatable {
        let id: UUID
        let label: SegmentLabel
        let distanceM: Int
        let timeMs: Int
        let splitMs: Int
        /// Mean of the read rates, to 0.1; 0 when none was read.
        let rate: Double
        let isInterval: Bool
        let repTimesMs: [Int]?
        let repDistancesM: [Int]?
        /// `0` where a rep's rate wasn't read, in the order of `repTimesMs`.
        let repRates: [Int]?
        /// In the poster's folder, under the group: `<poster>/<group>/<position>.jpg`.
        let monitorPhotoPath: String?
        let screenPhotoPaths: [String]?

        enum CodingKeys: String, CodingKey {
            case id, label, rate
            case distanceM = "distance_m"
            case timeMs = "time_ms"
            case splitMs = "split_ms"
            case isInterval = "is_interval"
            case repTimesMs = "rep_times_ms"
            case repDistancesM = "rep_distances_m"
            case repRates = "rep_rates"
            case monitorPhotoPath = "monitor_photo_path"
            case screenPhotoPaths = "screen_photo_paths"
        }
    }

    /// A result for one test, as `AutoRanking` found it on this rower's pieces. The database checks
    /// it against the segment and the test before recording it.
    struct Result: Encodable, Equatable {
        let segmentId: UUID
        let distanceKey: String
        let distanceM: Int
        let timeMs: Int
        let splitMs: Int
        let isDurationBased: Bool

        enum CodingKeys: String, CodingKey {
            case segmentId = "segment_id"
            case distanceKey = "distance_key"
            case distanceM = "distance_m"
            case timeMs = "time_ms"
            case splitMs = "split_ms"
            case isDurationBased = "is_duration_based"
        }
    }

    struct Rower: Encodable, Equatable {
        let userId: UUID
        let isPoster: Bool
        /// The poster's alone; nil for everyone else.
        let caption: String?
        let rpe: Int?
        let workoutId: UUID?
        let ergEventId: UUID?
        /// The poster's badge when they chose a test ("2k test"); everyone else's is the zone.
        let workoutLabel: String?
        /// The poster's choice; `.everyone` for the others.
        let visibility: PostVisibility
        let segment: Segment
        let results: [Result]

        enum CodingKeys: String, CodingKey {
            case userId = "user_id"
            case isPoster = "is_poster"
            case caption, rpe, visibility, segment, results
            case workoutId = "workout_id"
            case ergEventId = "erg_event_id"
            case workoutLabel = "workout_label"
        }
    }

    let group: UUID
    let photoVerified: Bool
    let isRanked: Bool
    let zone: String
    /// The poster's local calendar day, `yyyy-MM-dd`.
    let sessionDate: String
    let rowers: [Rower]

    enum CodingKeys: String, CodingKey {
        case group, zone, rowers
        case photoVerified = "photo_verified"
        case isRanked = "is_ranked"
        case sessionDate = "session_date"
    }
}
