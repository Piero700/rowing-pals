//
//  CheckSplitsViewModel.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Check your splits (decision 112): the reps of a post someone else made for you, rowing in turns,
/// to correct or remove before saving. A continuous piece is one rep, which can't be removed (delete
/// the post instead). The post's test results are worked out again from the edited reps with
/// `AutoRanking`, as when posting, and the database checks them against the reps.
@Observable
final class CheckSplitsViewModel {
    /// One rep as it's being edited: the time and metres as typed, the split worked out from them.
    struct EditableRep: Identifiable, Equatable {
        let id = UUID()
        /// As `DurationTextField` shows it: "1:45", "1:44.6".
        var timeText: String
        var metresText: String
        /// The monitor's rate for the rep, unchanged by editing; 0 when it wasn't read.
        let rate: Int

        init(distanceM: Int, timeMs: Int, rate: Int) {
            timeText = DurationEntry.text(entry: DurationEntry.entry(milliseconds: timeMs))
            metresText = String(distanceM)
            self.rate = rate
        }

        var timeMs: Int? {
            guard let ms = DurationEntry.milliseconds(entry: DurationEntry.entry(from: timeText, allowsTenths: true)),
                  ms > 0 else { return nil }
            return ms
        }

        var distanceM: Int? {
            guard let metres = Int(metresText.filter(\.isWholeNumber)), metres > 0 else { return nil }
            return metres
        }

        /// Per 500 m, from the typed time and metres.
        var splitMs: Int? {
            guard let timeMs, let distanceM else { return nil }
            return Int((Double(timeMs) * 500 / Double(distanceM)).rounded())
        }
    }

    /// What the screen opens with: the post's one segment and whether it counts for the leaderboards.
    struct Loaded {
        struct Rep {
            let distanceM: Int
            let timeMs: Int
            let rate: Int
        }
        let segmentId: UUID
        let isInterval: Bool
        let reps: [Rep]
        let isRanked: Bool
        /// The standard tests plus the rower's club tests.
        let tests: [StandardTest]
    }

    static let emptyRepMessage = "Every rep needs a time and metres."

    let sessionId: UUID
    var reps: [EditableRep] = []
    private(set) var isInterval = true
    private(set) var hasLoaded = false
    private(set) var isSaving = false
    var errorMessage: String?

    private var segmentId: UUID?
    private var isRanked = false
    private var tests: [StandardTest] = StandardTest.all
    private var original: [(distanceM: Int, timeMs: Int)] = []

    init(sessionId: UUID, loaded: Loaded? = nil) {
        self.sessionId = sessionId
        if let loaded { apply(loaded) }
    }

    private func apply(_ loaded: Loaded) {
        segmentId = loaded.segmentId
        isInterval = loaded.isInterval
        isRanked = loaded.isRanked
        tests = loaded.tests
        // A continuous piece is a single rep here.
        let reps = loaded.isInterval ? loaded.reps : Array(loaded.reps.prefix(1))
        self.reps = reps.map { EditableRep(distanceM: $0.distanceM, timeMs: $0.timeMs, rate: $0.rate) }
        original = reps.map { ($0.distanceM, $0.timeMs) }
        hasLoaded = true
    }

    // MARK: - Editing

    /// At least one rep stays: removing the last would leave an empty post (delete it instead).
    var canRemoveReps: Bool { reps.count > 1 }

    func remove(_ id: EditableRep.ID) {
        guard canRemoveReps else { return }
        reps.removeAll { $0.id == id }
    }

    /// Why Save is greyed out, or nil when it can save.
    var saveBlocker: String? {
        reps.contains { $0.timeMs == nil || $0.distanceM == nil } ? Self.emptyRepMessage : nil
    }

    /// Whether anything differs from the post as it was opened.
    var hasChanges: Bool {
        reps.count != original.count
            || zip(reps, original).contains { $0.distanceM != $1.distanceM || $0.timeMs != $1.timeMs }
    }

    /// The session's totals as edited, for the line under the reps.
    var totalDistanceM: Int { reps.compactMap(\.distanceM).reduce(0, +) }
    var totalTimeMs: Int { reps.compactMap(\.timeMs).reduce(0, +) }

    /// What `correct_turns_session` gets; nil while a rep is missing its time or metres.
    func correction() -> TurnsCorrection? {
        guard saveBlocker == nil, let segmentId, !reps.isEmpty else { return nil }
        let times = reps.compactMap(\.timeMs)
        let distances = reps.compactMap(\.distanceM)
        guard times.count == reps.count, distances.count == reps.count else { return nil }

        var results: [TurnsPostPayload.Result] = []
        if isRanked {
            let piece = AutoRanking.Piece(
                segmentId: segmentId, label: .main,
                distanceM: isInterval ? 0 : distances[0],
                timeMs: isInterval ? 0 : times[0],
                isInterval: isInterval,
                reps: Array(zip(distances, times)).map { (distanceM: $0.0, timeMs: $0.1) })
            results = AutoRanking.results(for: [piece], tests: tests).compactMap { result in
                guard let test = tests.first(where: { $0.key == result.key }) else { return nil }
                return TurnsPostPayload.Result(
                    segmentId: result.segmentId, distanceKey: result.key, distanceM: result.distanceM,
                    timeMs: result.timeMs, splitMs: result.splitMs, isDurationBased: test.isDurationBased)
            }
        }
        return TurnsCorrection(sessionId: sessionId, repTimesMs: times, repDistancesM: distances,
                               repRates: reps.map(\.rate), results: results)
    }

    // MARK: - Loading and saving

    @MainActor
    func load() async {
        guard !hasLoaded else { return }
        struct Row: Decodable {
            struct SegmentRow: Decodable {
                let id: UUID
                let position: Int
                let distanceM: Int
                let timeMs: Int
                let rate: Double?
                let isInterval: Bool?
                let repTimesMs: [Int]?
                let repDistancesM: [Int]?
                let repRates: [Int]?
                enum CodingKeys: String, CodingKey {
                    case id, position, rate
                    case distanceM = "distance_m"
                    case timeMs = "time_ms"
                    case isInterval = "is_interval"
                    case repTimesMs = "rep_times_ms"
                    case repDistancesM = "rep_distances_m"
                    case repRates = "rep_rates"
                }
            }
            let isRanked: Bool?
            let segments: [SegmentRow]
            enum CodingKeys: String, CodingKey {
                case isRanked = "is_ranked"
                case segments
            }
        }
        do {
            let row: Row = try await SupabaseService.shared
                .from("sessions")
                .select("is_ranked, segments(id, position, distance_m, time_ms, rate, is_interval, rep_times_ms, rep_distances_m, rep_rates)")
                .eq("id", value: sessionId)
                .single()
                .execute()
                .value
            guard let segment = row.segments.min(by: { $0.position < $1.position }) else {
                errorMessage = "This post has no pieces to check."
                return
            }
            let clubTests = (try? await ClubTestService.mine().tests) ?? []
            apply(Self.loaded(from: segment.id, isInterval: segment.isInterval == true,
                              distanceM: segment.distanceM, timeMs: segment.timeMs, rate: segment.rate,
                              repTimesMs: segment.repTimesMs, repDistancesM: segment.repDistancesM,
                              repRates: segment.repRates, isRanked: row.isRanked ?? false,
                              tests: StandardTest.all + clubTests.map(\.asTest)))
            errorMessage = nil
        } catch {
            errorMessage = "Couldn’t load your splits. \(error.localizedDescription)"
        }
    }

    /// The stored segment as reps: an interval's three arrays, or the whole piece as one rep.
    private static func loaded(from segmentId: UUID, isInterval: Bool, distanceM: Int, timeMs: Int,
                               rate: Double?, repTimesMs: [Int]?, repDistancesM: [Int]?, repRates: [Int]?,
                               isRanked: Bool, tests: [StandardTest]) -> Loaded {
        let wholeRate = Int((rate ?? 0).rounded())
        var reps: [Loaded.Rep] = []
        if isInterval, let repTimesMs, let repDistancesM {
            reps = zip(repTimesMs, repDistancesM).enumerated().map { index, pair in
                let rate = repRates.flatMap { $0.indices.contains(index) ? $0[index] : nil } ?? 0
                return Loaded.Rep(distanceM: pair.1, timeMs: pair.0, rate: rate)
            }
        }
        let isRepTable = isInterval && !reps.isEmpty
        if !isRepTable {
            reps = [Loaded.Rep(distanceM: distanceM, timeMs: timeMs, rate: wholeRate)]
        }
        return Loaded(segmentId: segmentId, isInterval: isRepTable, reps: reps, isRanked: isRanked, tests: tests)
    }

    /// Saves the corrected reps; true when the post has them.
    @MainActor
    func save() async -> Bool {
        guard let correction = correction(), !isSaving else { return false }
        isSaving = true
        defer { isSaving = false }
        do {
            try await TurnsPostService.correct(correction)
            errorMessage = nil
            original = reps.compactMap { rep in
                guard let distance = rep.distanceM, let time = rep.timeMs else { return nil }
                return (distance, time)
            }
            return true
        } catch {
            errorMessage = "Couldn’t save your splits. \(Self.message(for: error))"
            return false
        }
    }

    /// The database's own words when it refused ("Keep at least one rep, or delete the post.").
    private static func message(for error: Error) -> String {
        if let postgrest = error as? PostgrestError { return postgrest.message }
        return error.localizedDescription
    }
}
