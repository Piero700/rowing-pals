//
//  TestLeaderboardViewModel.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Owns one standard distance's leaderboard. Gender/Level filter on
/// `test_results`' own snapshot columns (`gender_at_time`/
/// `category_at_time`), never a live join to `profiles` — task 11's whole
/// point. Scope (redesign phase D — see `RankingsFilters`) intersects
/// against `SocialScope.userIds()` instead, same as the Volume board, since
/// scope is about who's included today, not what a rower's level was when
/// they set the result. Only each rower's best result for this distance is
/// shown.
@Observable
final class TestLeaderboardViewModel {
    struct Row: Identifiable {
        let id: UUID // user_id — one row per rower, already reduced to their best
        let rank: Int
        let name: String
        let club: String?
        /// The club carries the verified tag (decision 98).
        var clubIsVerified = false
        /// Time for a distance test, distance for a duration test — see
        /// `StandardTest.isDurationBased`.
        let primaryValue: String
        let splitValue: String
        /// Strokes per minute from the result's segment; "—" when it has none or the best is ENTERED.
        var rateValue = "—"
        let category: RowerCategory
        let dateLabel: String
        let isRecentPB: Bool
        /// The rower's best here is one they typed in, not a photographed result.
        var isEntered = false
        /// From a batched `daily_totals` fetch computed client-side via
        /// `StreakCalculator`, not a `current_streak(...)` RPC call per row.
        let streakDays: Int
    }

    let test: StandardTest
    var filters = RankingsFilters.initial {
        didSet { guard oldValue != filters else { return }; Task { await reload() } }
    }

    var rows: [Row] = []
    /// The signed-in rower, so the wide table can mark their row.
    var viewerId: UUID?
    /// The viewer's gender, level and club — what the board opens on and Reset returns to.
    var ownGroup: ViewerGroup?
    var isLoading = false
    var errorMessage: String?

    private var reloadTask: Task<Void, Never>?
    private var hasLoadedOnce = false

    init(test: StandardTest, filters: RankingsFilters = .initial) {
        self.test = test
        self.filters = filters
    }

    /// "24" for a whole rate, "24.5" otherwise; "—" with no segment rate or for an ENTERED best.
    static func rateValue(rate: Double?, isEntered: Bool) -> String {
        guard !isEntered, let rate else { return "—" }
        return rate.formattedRate
    }

    @MainActor
    func loadInitial() async {
        guard !hasLoadedOnce else { return }
        hasLoadedOnce = true

        // Opens on the viewer's own group (decision 37); changing `filters` reloads.
        ownGroup = await ViewerGroup.load()
        if let ownGroup, ownGroup.filters != filters {
            filters = ownGroup.filters
        } else {
            await reload()
        }
    }

    /// Cancels any reload already in flight before starting a new one —
    /// same fix as the metres leaderboard's: without it, rapid filter taps
    /// let whichever response resolves last win, regardless of which
    /// filters are actually selected by the time it lands.
    @MainActor
    func reload() async {
        reloadTask?.cancel()
        let task = Task { await performReload() }
        reloadTask = task
        await task.value
    }

    @MainActor
    private func performReload() async {
        guard !Task.isCancelled else { return }
        isLoading = true
        let perf = PerfLog.start()
        defer { isLoading = false; if !Task.isCancelled { PerfLog.done("Test board", since: perf) } }

        if viewerId == nil { viewerId = try? await SupabaseService.shared.auth.session.user.id }
        do {
            let scopeIds = try await filters.scope.rankedUserIds()
            guard !Task.isCancelled else { return }
            guard !scopeIds.isEmpty else {
                rows = []
                errorMessage = nil
                return
            }

            struct ResultRow: Decodable {
                struct Author: Decodable {
                    typealias Club = ClubNameRef
                    let displayName: String
                    let club: Club?
                    enum CodingKeys: String, CodingKey {
                        case displayName = "display_name"
                        case club = "clubs"
                    }
                }

                let userId: UUID
                let distanceM: Int
                let timeMs: Int
                let splitMs: Int
                let categoryAtTime: RowerCategory
                let setAt: Date
                let author: Author
                /// The photographed result's segment, which holds the stroke rate; nil for an entered best.
                var segment: SegmentRate?
                /// Typed in on "Your bests", not photographed (user, 2026-12-11): marked "Entered".
                var isEntered = false

                enum CodingKeys: String, CodingKey {
                    case userId = "user_id"
                    case distanceM = "distance_m"
                    case timeMs = "time_ms"
                    case splitMs = "split_ms"
                    case categoryAtTime = "category_at_time"
                    case setAt = "set_at"
                    case author = "profiles"
                    case segment = "segments"
                }
            }

            struct SegmentRate: Decodable { let rate: Double? }

            // Photographed results, and the bests rowers typed in (entered_results, user
            // 2026-12-11): the board shows each rower's better of the two.
            func query(_ table: String, columns: String) -> PostgrestFilterBuilder {
                var query = SupabaseService.shared
                    .from(table)
                    .select(columns)
                    .eq("distance_key", value: test.key)
                    .in("user_id", values: scopeIds)
                if let gender = filters.gender {
                    query = query.eq("gender_at_time", value: gender.rawValue)
                }
                if let level = filters.level {
                    query = query.eq("category_at_time", value: level.rawValue)
                }
                return query
            }

            let columns = """
                user_id, distance_m, time_ms, split_ms, category_at_time, set_at, \
                profiles(display_name, clubs(*))
                """
            async let photographed: [ResultRow] = query("test_results", columns: columns + ", segments(rate)").execute().value
            // Before the entered-bests migration has run there are none.
            async let enteredRequest: [ResultRow]? = try? await query("entered_results", columns: columns).execute().value
            let entered = (await enteredRequest ?? []).map { row in
                var row = row
                row.isEntered = true
                return row
            }
            let resultRows: [ResultRow] = try await photographed + entered
            guard !Task.isCancelled else { return }

            // One row per rower — their best result for this distance,
            // "better" meaning faster (distance tests) or farther
            // (duration tests).
            var bestByUser: [UUID: ResultRow] = [:]
            for row in resultRows {
                guard let existing = bestByUser[row.userId] else {
                    bestByUser[row.userId] = row
                    continue
                }
                let isBetter = test.isDurationBased ? row.distanceM > existing.distanceM : row.timeMs < existing.timeMs
                if isBetter { bestByUser[row.userId] = row }
            }

            let sorted = bestByUser.values.sorted {
                test.isDurationBased ? $0.distanceM > $1.distanceM : $0.timeMs < $1.timeMs
            }

            let formatter = DateFormatter()
            formatter.dateFormat = "d MMM"
            let sevenDaysAgo = Date().addingTimeInterval(-7 * 86400)

            // Streak, batched into one `daily_totals` query across every
            // rower on this board rather than one `current_streak(...)`
            // RPC call per row — see StreakCalculator's doc comment and
            // docs/schema.sql's `current_streak`. Best-effort: a failure
            // here just leaves streak badges unresolved, not the whole board.
            struct StreakRow: Decodable {
                let userId: UUID
                let day: String
                let sessionCount: Int
                enum CodingKeys: String, CodingKey {
                    case userId = "user_id"
                    case day
                    case sessionCount = "session_count"
                }
            }
            var activeDaysByUser: [UUID: Set<String>] = [:]
            if !sorted.isEmpty {
                let streakRows: [StreakRow] = (try? await SupabaseService.shared
                    .from("daily_totals")
                    .select("user_id, day, session_count")
                    .in("user_id", values: sorted.map(\.userId))
                    .gte("day", value: StreakCalculator.earliestRelevantDay())
                    .execute()
                    .value) ?? []
                for row in streakRows where row.sessionCount > 0 {
                    activeDaysByUser[row.userId, default: []].insert(row.day)
                }
            }

            rows = sorted.enumerated().map { index, row in
                Row(
                    id: row.userId,
                    rank: index + 1,
                    name: row.author.displayName,
                    club: row.author.club?.name,
                    clubIsVerified: row.author.club?.isVerified ?? false,
                    // Duration tests (e.g. 30'): the metric is distance covered, unit-aware.
                    // Distance tests (e.g. 2k): the metric is total time taken to finish —
                    // elapsed time, never watts, so this stays formattedDurationMs.
                    primaryValue: test.isDurationBased ? row.distanceM.formattedMetres : row.timeMs.formattedDurationMs,
                    splitValue: row.splitMs.formattedPace(display: .current),
                    rateValue: Self.rateValue(rate: row.segment?.rate, isEntered: row.isEntered),
                    category: row.categoryAtTime,
                    dateLabel: formatter.string(from: row.setAt),
                    isRecentPB: !row.isEntered && row.setAt >= sevenDaysAgo,
                    isEntered: row.isEntered,
                    streakDays: StreakCalculator.streak(activeDays: activeDaysByUser[row.userId] ?? [])
                )
            }
            errorMessage = nil
        } catch {
            guard !Task.isCancelled else { return }
            print("Test leaderboard query failed (\(test.key), filters \(filters)): \(error)")
            errorMessage = error.localizedDescription
        }
    }
}
