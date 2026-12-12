//
//  MetresLeaderboardViewModel.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Owns the metres leaderboard's Week/Month/Year period, Male/Female
/// filter, and Following/My Club scope. Erg metres only (decision 54).
/// Aggregates from `daily_totals` only, never `sessions`, per task 13.
@Observable
final class MetresLeaderboardViewModel {
    enum Period: Int, CaseIterable {
        case week, month, year

        var label: String {
            switch self {
            case .week: "Week"
            case .month: "Month"
            case .year: "Year"
            }
        }
    }

    struct Row: Identifiable {
        let userId: UUID
        var id: UUID { userId }
        let rank: Int
        let name: String
        let club: String?
        /// The club carries the verified tag (decision 98).
        var clubIsVerified = false
        let level: RowerCategory?
        let metres: Int
        let isCurrentUser: Bool
        /// From a batched `daily_totals` fetch computed client-side via
        /// `StreakCalculator`, not a `current_streak(...)` RPC call per row.
        let streakDays: Int
    }

    var period: Period = .week {
        didSet { guard oldValue != period else { return }; Task { await reload() } }
    }
    /// Gender, level and scope, set from the Filters sheet; opens on the viewer's own group
    /// (decision 37).
    var filters = RankingsFilters.initial {
        didSet { guard oldValue != filters else { return }; Task { await reload() } }
    }
    var rankedRows: [Row] = []
    /// The viewer's gender, level and club — what the board opens on and Reset returns to.
    var ownGroup: ViewerGroup?

    /// Whether the viewer is in the group these filters select, whether or not they have
    /// logged metres in the period — tells "no metres yet" apart from "not in this group".
    var viewerMatchesFilters: Bool {
        guard let ownUserId else { return false }
        return aggregates[ownUserId] != nil
    }
    /// My club with no club (decision 24): the board offers "Find a club" instead.
    var viewerHasNoClub = false
    /// False for a coach-only account: never on a board, so no "You" card (decision 34).
    var viewerIsRower = true
    var isLoading = false
    var errorMessage: String?

    private struct Aggregate {
        let name: String
        let club: String?
        var clubIsVerified = false
        var level: RowerCategory? = nil
        var distanceM = 0
        var streakDays = 0
    }

    private var aggregates: [UUID: Aggregate] = [:]
    private var ownUserId: UUID?
    private var hasLoadedOnce = false
    /// The in-flight reload, if any — tapping Week/Month/Year (or any other
    /// filter) in quick succession fires a `reload()` per tap, and without
    /// this, whichever request happened to resolve *last* would win and
    /// overwrite the screen, regardless of which tab was actually selected
    /// by the time it landed. Cancelling the previous one on every new call
    /// makes only the most recent request able to commit its results.
    private var reloadTask: Task<Void, Never>?

#if DEBUG
    /// Set by `seed`: nothing then asks the server.
    private var isSeeded = false

    /// For tests: shows these rows under these filters, and does not ask the server.
    func seed(rows: [Row], filters: RankingsFilters = .initial) {
        isSeeded = true
        hasLoadedOnce = true
        self.filters = filters
        rankedRows = rows
    }
#endif

    @MainActor
    func loadInitial() async {
        guard !hasLoadedOnce else { return }
        hasLoadedOnce = true

        ownUserId = try? await SupabaseService.shared.auth.session.user.id
        // Opens on the viewer's own group (decision 37); changing `filters` reloads.
        ownGroup = await ViewerGroup.load()
        if let ownGroup, ownGroup.filters != filters {
            filters = ownGroup.filters
        } else {
            await reload()
        }
    }

    /// Cancels any reload already in flight, then runs a fresh one and
    /// waits for it — callers (including `.refreshable`) can `await` this
    /// and know it reflects the current filters, not a superseded one.
    @MainActor
    func reload() async {
#if DEBUG
        guard !isSeeded else { return }
#endif
        reloadTask?.cancel()
        let task = Task { await performReload() }
        reloadTask = task
        await task.value
    }

    @MainActor
    private func performReload() async {
        guard !Task.isCancelled else { return }
        isLoading = true
        if let viewer = try? await ViewerContext.shared.current() { viewerIsRower = viewer.isRower }
        let perf = PerfLog.start()
        defer { isLoading = false; if !Task.isCancelled { PerfLog.done("Rankings volume", since: perf) } }

        do {
            let scopeIds = try await filters.scope.rankedUserIds()
            guard !Task.isCancelled else { return }
            // My club always includes the viewer, so an empty scope there means no club.
            viewerHasNoClub = filters.scope == .myClub && scopeIds.isEmpty
            if scopeIds.isEmpty {
                aggregates = [:]
                rankedRows = []
                errorMessage = nil
                return
            }

            struct ProfileRow: Decodable {
                typealias Club = ClubNameRef
                let id: UUID
                let displayName: String
                let category: RowerCategory?
                let club: Club?

                enum CodingKeys: String, CodingKey {
                    case id
                    case displayName = "display_name"
                    case category
                    case club = "clubs"
                }
            }

            var profileQuery = SupabaseService.shared
                .from("profiles")
                .select("id, display_name, category, clubs(*)")
                .in("id", values: scopeIds)
            if let gender = filters.gender { profileQuery = profileQuery.eq("gender", value: gender.rawValue) }
            if let level = filters.level { profileQuery = profileQuery.eq("category", value: level.rawValue) }
            let profileRequest = profileQuery

            struct TotalRow: Decodable {
                let userId: UUID
                let distanceM: Int

                // The leaderboards read the `ranked_*` columns, not the
                // personal ones: a session left off "Include on leaderboards"
                // (and every manual entry) counts for its owner's own totals
                // and streak but never here (redesign phase F). Erg metres
                // only (decision 54).
                enum CodingKeys: String, CodingKey {
                    case userId = "user_id"
                    case distanceM = "ranked_erg_distance_m"
                }
            }

            // Streak, per task's redesign handoff §3 — one row's worth of
            // what `StreakCalculator` needs (day + whether a session was
            // logged), unfiltered by period since the walk can legitimately
            // reach back up to 730 days. Batched into the same `.in
            // ("user_id", ...)` shape as `totalRows` below, fetched
            // concurrently since the two are independent — never one
            // `current_streak(...)` RPC call per row (see StreakCalculator's
            // doc comment and docs/schema.sql's `current_streak`).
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

            // The rowers, their distances and their streaks, all at once: totals and streaks are
            // asked for the whole scope and matched to the rowers the filters keep.
            async let profileRowsTask: [ProfileRow] = profileRequest.execute().value
            async let totalRowsTask: [TotalRow] = SupabaseService.shared
                .from("daily_totals")
                .select("user_id, ranked_erg_distance_m")
                .in("user_id", values: scopeIds)
                .gte("day", value: Self.periodStartString(for: period))
                .execute()
                .value

            // Best-effort: a failure here just leaves streak badges
            // unresolved (0, no badge) rather than failing the whole board.
            async let streakRowsTask: [StreakRow] = (try? await SupabaseService.shared
                .from("daily_totals")
                .select("user_id, day, session_count")
                .in("user_id", values: scopeIds)
                .gte("day", value: StreakCalculator.earliestRelevantDay())
                .execute()
                .value) ?? []

            let (profileRows, totalRows, streakRows) = try await (profileRowsTask, totalRowsTask, streakRowsTask)
            guard !Task.isCancelled else { return }

            guard !profileRows.isEmpty else {
                aggregates = [:]
                rankedRows = []
                errorMessage = nil
                return
            }

            var newAggregates: [UUID: Aggregate] = [:]
            for row in profileRows {
                newAggregates[row.id] = Aggregate(name: row.displayName, club: row.club?.name,
                                                  clubIsVerified: row.club?.isVerified ?? false, level: row.category)
            }
            for row in totalRows {
                newAggregates[row.userId]?.distanceM += row.distanceM
            }

            var activeDaysByUser: [UUID: Set<String>] = [:]
            for row in streakRows where row.sessionCount > 0 {
                activeDaysByUser[row.userId, default: []].insert(row.day)
            }
            for (userId, days) in activeDaysByUser {
                newAggregates[userId]?.streakDays = StreakCalculator.streak(activeDays: days)
            }

            aggregates = newAggregates
            rankedRows = Self.rank(newAggregates, currentUserId: ownUserId)
            errorMessage = nil
        } catch {
            print("Metres leaderboard query failed (period \(period), filters \(filters)): \(error)")
            errorMessage = error.localizedDescription
        }
    }

    /// Rows with nothing logged this period are left off entirely, current
    /// user included — a "You · 0m" pinned row has nothing to say.
    private static func rank(_ aggregates: [UUID: Aggregate], currentUserId: UUID?) -> [Row] {
        func metres(_ aggregate: Aggregate) -> Int { aggregate.distanceM }

        return aggregates
            .filter { metres($0.value) > 0 }
            .sorted { metres($0.value) > metres($1.value) }
            .enumerated()
            .map { index, entry in
                let (userId, aggregate) = entry
                return Row(
                    userId: userId,
                    rank: index + 1,
                    name: aggregate.name,
                    club: aggregate.club,
                    clubIsVerified: aggregate.clubIsVerified,
                    level: aggregate.level,
                    metres: metres(aggregate),
                    isCurrentUser: userId == currentUserId,
                    streakDays: aggregate.streakDays
                )
            }
    }

    /// The period's start day as "yyyy-MM-dd", calendar-aligned — Week is
    /// the current ISO week (Monday start, matching `current_streak`'s own
    /// week convention in docs/schema.sql), Month and Year the current
    /// calendar month/year, not a rolling N-day window. A leaderboard needs
    /// everyone comparing the same window, not each rower's personal
    /// trailing period.
    private static func periodStartString(for period: Period, today: Date = Date()) -> String {
        var calendar = Calendar.current
        calendar.firstWeekday = 2

        let start: Date
        switch period {
        case .week: start = calendar.dateInterval(of: .weekOfYear, for: today)?.start ?? today
        case .month: start = calendar.dateInterval(of: .month, for: today)?.start ?? today
        case .year: start = calendar.dateInterval(of: .year, for: today)?.start ?? today
        }

        let formatter = DateFormatter()
        formatter.calendar = Calendar.current
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: start)
    }
}
