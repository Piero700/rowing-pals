//
//  TestsViewModel.swift
//  Rowing Pals
//

import Foundation
import PaceEngine
import Supabase

/// Owns the distance picker's own-PB lookups — one per standard distance, then one per club
/// test (decision 28) — so the grid doubles as a personal scoreboard (design brief, Screen 6A).
@Observable
final class TestsViewModel {
    struct Tile: Identifiable {
        let test: StandardTest
        /// Set for a club test, which admins and up can delete from its board.
        var clubTest: ClubTest?
        /// nil shows a quiet "—" — no result for this distance yet.
        let displayValue: String?
        /// Your predicted time for a distance test (decision 31); nil for a timed test, or
        /// when there isn't enough data for a prediction.
        var predicted: String?
        var id: String { test.key }
    }

    var tiles: [Tile] = StandardTest.all.map { Tile(test: $0, displayValue: nil) }
    /// The rower's club tests, and whether they may add or delete them.
    var clubTests = ClubTestService.MyClubTests.none
    /// "Best in your group" (decision 37): 2k and 5k among the viewer's gender and level in
    /// their club. Empty without a club or a gender on file.
    var groupBests: [GroupBest] = []
    /// "Senior men · My club".
    var groupCaption: String?
    var isLoading = false

    // MARK: Wide Rankings (decision 118)

    /// Gender, level and scope for the wide screen's board and the "You #N" on each tile; opens on
    /// the viewer's own group (decision 37).
    var filters = RankingsFilters.initial {
        didSet { guard oldValue != filters, ranksHaveLoaded else { return }; Task { await loadViewerRanks() } }
    }
    /// The viewer's own group, which the filters open on and the Filters sheet's Reset returns to.
    private(set) var ownGroup: ViewerGroup?
    /// The viewer's place on each test's board under `filters`, by test key; a test they are not
    /// on has no entry.
    private(set) var viewerRanks: [String: Int] = [:]
    /// The viewer's best on each test, formatted as on its tile, by test key.
    private(set) var viewerBests: [String: String] = [:]

    private var ranksHaveLoaded = false
    private var hasAppliedOwnGroup = false
    private var ranksTask: Task<Void, Never>?

    /// The tests the group cards show, in order.
    static let groupBestKeys = ["2k", "5k"]

    @MainActor
    func loadOwnPBs() async {
        isLoading = true
        let perf = PerfLog.start()
        defer { isLoading = false; PerfLog.done("Test results", since: perf) }

        guard let userId = try? await SupabaseService.shared.auth.session.user.id else { return }
        // The group cards load alongside everything else; they don't wait for the grid.
        async let groups: Void = loadGroupBests(viewerId: userId)

        nonisolated struct ResultRow: Decodable {
            let distanceKey: String
            let distanceM: Int
            let timeMs: Int

            enum CodingKeys: String, CodingKey {
                case distanceKey = "distance_key"
                case distanceM = "distance_m"
                case timeMs = "time_ms"
            }
        }

        // The club's tests and your results, at once. Before the club-tests migration has run,
        // the club's tests are simply none.
        async let clubTestsRequest = try? await ClubTestService.mine()
        async let resultsRequest: [ResultRow]? = try? await SupabaseService.shared
            .from("test_results")
            .select("distance_key, distance_m, time_ms")
            .eq("user_id", value: userId)
            .execute()
            .value
        // Your typed-in bests count here too, as on the leaderboards (user, 2026-12-11).
        async let enteredRequest: [ResultRow]? = try? await SupabaseService.shared
            .from("entered_results")
            .select("distance_key, distance_m, time_ms")
            .eq("user_id", value: userId)
            .execute()
            .value
        let (myClubTests, photographedRows, enteredRows) = await (clubTestsRequest, resultsRequest, enteredRequest)
        let resultRows = photographedRows.map { $0 + (enteredRows ?? []) }
        clubTests = myClubTests ?? .none
        let tests = StandardTest.all + clubTests.tests.map(\.asTest)
        guard let rows = resultRows else {
            await groups
            return
        }

        var bestByKey: [String: ResultRow] = [:]
        for row in rows {
            guard let test = tests.first(where: { $0.key == row.distanceKey }) else { continue }
            guard let existing = bestByKey[row.distanceKey] else {
                bestByKey[row.distanceKey] = row
                continue
            }
            let isBetter = test.isDurationBased ? row.distanceM > existing.distanceM : row.timeMs < existing.timeMs
            if isBetter { bestByKey[row.distanceKey] = row }
        }

        let clubTestsByKey = Dictionary(uniqueKeysWithValues: clubTests.tests.map { ($0.key, $0) })
        tiles = tests.map { test in
            // Duration tests show distance covered (unit-aware); distance
            // tests show total time taken — elapsed time, not a split, so
            // it stays formattedDurationMs regardless of paceDisplay.
            let display = bestByKey[test.key].map { row in
                test.isDurationBased ? row.distanceM.formattedMetres : row.timeMs.formattedDurationMs
            }
            return Tile(test: test, clubTest: clubTestsByKey[test.key], displayValue: display)
        }
        viewerBests = Dictionary(uniqueKeysWithValues: tiles.compactMap { tile in
            tile.displayValue.map { (tile.test.key, $0) }
        })
        await loadPredictions()
        // A club test added or removed changes which boards there are to rank on.
        if ranksHaveLoaded { await loadViewerRanks() }
        await groups
    }

    /// The viewer's place on every test board under the current filters: the same queries the
    /// boards run (photographed results and typed-in bests, scoped and filtered alike), asked for
    /// every test at once. A newer call cancels an older one still in flight.
    @MainActor
    func loadViewerRanks() async {
        ranksTask?.cancel()
        let task = Task { await performLoadViewerRanks() }
        ranksTask = task
        await task.value
    }

    @MainActor
    private func performLoadViewerRanks() async {
        guard let viewerId = try? await SupabaseService.shared.auth.session.user.id else { return }
        if !hasAppliedOwnGroup {
            hasAppliedOwnGroup = true
            ownGroup = await ViewerGroup.load()
            // Not yet "loaded", so this assignment doesn't start a second load.
            if let ownGroup, ownGroup.filters != filters { filters = ownGroup.filters }
        }
        ranksHaveLoaded = true
        guard !Task.isCancelled else { return }

        let tests = tiles.map(\.test)
        guard let scopeIds = try? await filters.scope.rankedUserIds(), !scopeIds.isEmpty, !tests.isEmpty else {
            if !Task.isCancelled { viewerRanks = [:] }
            return
        }

        nonisolated struct Row: Decodable {
            let userId: UUID
            let distanceM: Int
            let timeMs: Int
            enum CodingKeys: String, CodingKey {
                case userId = "user_id"
                case distanceM = "distance_m"
                case timeMs = "time_ms"
            }
        }
        let filters = filters
        // The board's own query for each test (one test, the same scope and filters), so a tile
        // and its board see the same rows; the tests are asked for at once.
        func request(_ table: String, key: String) async -> [Row]? {
            var query = SupabaseService.shared
                .from(table)
                .select("user_id, distance_m, time_ms")
                .eq("distance_key", value: key)
                .in("user_id", values: scopeIds)
            if let gender = filters.gender { query = query.eq("gender_at_time", value: gender.rawValue) }
            if let level = filters.level { query = query.eq("category_at_time", value: level.rawValue) }
            return try? await query.execute().value
        }
        var ranks: [String: Int] = [:]
        await withTaskGroup(of: (String, Int?).self) { group in
            for test in tests {
                group.addTask {
                    async let photographed = request("test_results", key: test.key)
                    // Before the entered-bests migration has run there are none.
                    async let entered = request("entered_results", key: test.key)
                    guard let photographedRows = await photographed else { return (test.key, nil) }
                    let rows = photographedRows + (await entered ?? [])
                    let board = ViewerRankRules.rankedBoard(
                        results: rows.map { (userId: $0.userId, distanceM: $0.distanceM, timeMs: $0.timeMs) },
                        isDurationBased: test.isDurationBased)
                    return (test.key, ViewerRankRules.viewerRank(rows: board, viewer: viewerId))
                }
            }
            for await (key, rank) in group { if let rank { ranks[key] = rank } }
        }
        guard !Task.isCancelled else { return }
        // Built afresh each time, so a test whose request failed shows "—", never an old place.
        viewerRanks = ranks
    }

    @MainActor
    private func loadGroupBests(viewerId: UUID) async {
        guard let group = await ViewerGroup.load(), let gender = group.gender, group.clubName != nil,
              let memberIds = try? await SocialScope.myClub.rankedUserIds(), !memberIds.isEmpty else {
            groupBests = []
            groupCaption = nil
            return
        }
        // Known at once (the viewer context is cached), so the section takes its place before
        // its numbers arrive and the grid below doesn't jump.
        groupCaption = group.filters.captionText
        nonisolated struct Row: Decodable {
            struct Author: Decodable {
                let displayName: String
                enum CodingKeys: String, CodingKey { case displayName = "display_name" }
            }
            let userId: UUID
            let distanceKey: String
            let timeMs: Int
            let author: Author
            enum CodingKeys: String, CodingKey {
                case userId = "user_id"
                case distanceKey = "distance_key"
                case timeMs = "time_ms"
                case author = "profiles"
            }
        }
        func request(_ table: String) async -> [Row]? {
            try? await SupabaseService.shared
                .from(table)
                .select("user_id, distance_key, time_ms, profiles(display_name)")
                .in("user_id", values: memberIds)
                .in("distance_key", values: Self.groupBestKeys)
                .eq("gender_at_time", value: gender.rawValue)
                .eq("category_at_time", value: group.level.rawValue)
                .execute()
                .value
        }
        // Typed-in bests count as on the leaderboards (user, 2026-12-11); none before the migration.
        async let photographed = request("test_results")
        async let entered = request("entered_results")
        guard let photographedRows = await photographed else {
            // No numbers to show: hide the section rather than leave placeholders.
            groupCaption = nil
            return
        }
        let rows = photographedRows + (await entered ?? [])

        groupBests = Self.groupBestKeys.compactMap { key in
            guard let test = StandardTest.all.first(where: { $0.key == key }) else { return nil }
            let results = rows.filter { $0.distanceKey == key }
                .map { GroupBest.Result(userId: $0.userId, name: $0.author.displayName, timeMs: $0.timeMs) }
            return GroupBest.make(test: test, results: results, viewerId: viewerId)
        }
    }

    /// The Pace Engine predicts a distance, so timed tests (4min, 30min, a club's 30s) get none.
    @MainActor
    private func loadPredictions() async {
        let distances = tiles.compactMap { tile -> Double? in
            if case .distance(let metres) = tile.test.target { Double(metres) } else { nil }
        }
        guard let predictions = try? await PredictionService.predictions(for: distances) else { return }
        tiles = tiles.map { tile in
            var tile = tile
            if case .distance(let metres) = tile.test.target,
               let prediction = predictions[Double(metres)],
               PredictionService.isShowable(prediction) {
                tile.predicted = prediction.predictedTotalTimeFormatted
            }
            return tile
        }
    }

    /// Deletes a club test and every result posted to it, then refreshes the grid.
    @MainActor
    func delete(_ clubTest: ClubTest) async throws {
        try await ClubTestService.delete(clubTest.id)
        await loadOwnPBs()
    }
}
