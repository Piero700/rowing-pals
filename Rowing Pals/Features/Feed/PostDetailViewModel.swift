//
//  PostDetailViewModel.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Owns one post's full detail — every segment, the gold test-result
/// banner (if the Main segment was confirmed as a test), reactions,
/// comments (through `thread`, shared with the full-screen thread), and
/// follow status for its author. Reactions and comments arrive live via
/// Supabase Realtime, not just on load.
@Observable
final class PostDetailViewModel {
    struct Author {
        let id: UUID
        let displayName: String
        let category: RowerCategory
        let gender: RowerGender?
        let club: String?
    }

    struct DetailSegment: Identifiable {
        let id: UUID
        let label: SegmentLabel
        let position: Int
        let distanceM: Int
        let timeMs: Int
        let splitMs: Int?
        let rate: Double?
        let monitorPhotoPath: String?
        /// The photos of the piece's next screens, joined onto it when posted (decision 111).
        var screenPhotoPaths: [String] = []
        /// Its numbers differ from what its photos read (user, 2026-12-11: shown as EDITED).
        var wasEdited = false
        /// An interval piece's reps, only when every one is there; empty otherwise.
        var reps: [FeedRep] = []

        /// Every photo of the piece, its first screen first.
        var photoPaths: [String] { [monitorPhotoPath].compactMap { $0 } + screenPhotoPaths }
    }

    /// One photo of the post as the full-screen viewer and the photo strip show it.
    struct PostPhoto: Identifiable, Equatable {
        let path: String
        let bucket: String
        /// "MAIN · 2 OF 3" for a piece's screens; nil for an extra photo or the selfie.
        let caption: String?
        var id: String { bucket + "/" + path }
    }

    struct TestBanner {
        let distanceLabel: String
        /// Time for a distance test, distance for a duration one.
        let valueLabel: String
        let isPersonalBest: Bool
        let overallRank: Int?
        /// e.g. "novice men" / "senior women" — nil if the author's own
        /// category/gender snapshot can't be labelled (shouldn't happen
        /// for a real confirmed test, but the banner degrades gracefully).
        let categoryLabel: String?
        let categoryRank: Int?
    }

    struct ReactionSummary: Identifiable {
        let kind: String
        var id: String { kind }
        var count: Int
        var reactedByMe: Bool
    }

    /// The four the design brief names explicitly, always shown even at
    /// zero; a viewer can react with more via the "+ " picker, and those
    /// only appear once somebody has actually used one.
    static let coreReactionKinds = ["fire", "grimace", "clap", "eyes"]
    static let extraReactionKinds = ["muscle", "wow", "boat"]

    let sessionId: UUID

    var author: Author?
    var type: SessionType = .erg
    var caption: String?
    var totalDistanceM = 0
    var totalTimeMs = 0
    var avgSplitMs: Int?
    var avgRate: Double?
    var photoVerified = false
    var loggedLate = false
    /// Badge text for the Main piece ("UT2", "2k test"); nil on posts made
    /// before redesign phase F.
    var workoutLabel: String?
    /// Extra gallery photos (`session_photos`), in order — beyond the two
    /// dual-camera shots and any other pieces' monitor photos.
    var galleryPaths: [String] = []
    var postedAt = Date()

    /// "Posted Thu 3 Dec 2026 at 18:42", in the viewer's own calendar and time zone: when the post
    /// went up, shown on the post only, never on the feed (user, 2026-12-11).
    var postedLabel: String { Self.postedLabel(postedAt) }

    nonisolated static func postedLabel(_ date: Date, calendar: Calendar = .current, timeZone: TimeZone = .current) -> String {
        let formatter = DateFormatterCache.formatter("EEE d MMM yyyy 'at' HH:mm", calendar: calendar,
                                                     timeZone: timeZone, locale: "en_GB")
        return "Posted \(formatter.string(from: date))"
    }
    var segments: [DetailSegment] = []
    var monitorURLs: [String: URL] = [:]
    var selfieURL: URL?
    /// The author's current streak — a single user here, so this computes
    /// `StreakCalculator.streak(...)` directly from their own `daily_totals`
    /// rows rather than going through a batched multi-author fetch (see
    /// FeedViewModel/leaderboard view models for that pattern, used where
    /// several authors are on screen at once).
    var authorStreakDays = 0

    var testBanner: TestBanner?
    var reactions: [ReactionSummary] = []
    /// Shared with the full-screen thread when it's opened from here.
    let thread: CommentThread

    /// Redesign phase E: not just following/not — a private author turns a
    /// follow into a pending request. The database decides which.
    var followState: FollowState = .notFollowing
    var authorFollowsViewer = false
    var isFollowBusy = false
    var isOwnPost = false
    /// False when the viewer sees this post only as its author's coach (decision 40).
    var canInteract = true
    var isBlocked = false
    /// Who the author trained with (decision 90).
    var tags: [SessionTag] = []
    /// Who the author can tag, loaded when they open the picker.
    private(set) var clubmates: [ClubMember] = []
    private(set) var isLoadingClubmates = false
    var tagError: String?

    var isLoading = false
    var errorMessage: String?

    private var ownUserId: UUID?
    private var realtimeChannel: RealtimeChannelV2?

    init(sessionId: UUID) {
        self.sessionId = sessionId
        self.thread = CommentThread(sessionId: sessionId)
    }

#if DEBUG
    /// Set by tests that fill the post in themselves, so `load` leaves it alone.
    private var isSeeded = false

    /// For tests: the post's fields are set directly, and the server isn't asked.
    func seed() { isSeeded = true }
#endif

    @MainActor
    func load() async {
#if DEBUG
        guard !isSeeded else { return }
#endif
        isLoading = true
        let perf = PerfLog.start()
        defer { isLoading = false; PerfLog.done("Workout", since: perf) }

        do {
            let userId = try await SupabaseService.shared.auth.session.user.id
            ownUserId = userId

            struct SessionRow: Decodable {
                struct AuthorRow: Decodable {
                    typealias Club = ClubNameRef
                    let id: UUID
                    let displayName: String
                    let category: RowerCategory
                    let gender: RowerGender?
                    let club: Club?
                    enum CodingKeys: String, CodingKey {
                        case id
                        case displayName = "display_name"
                        case category, gender
                        case club = "clubs"
                    }
                }
                struct SegmentRow: Decodable {
                    let id: UUID
                    let label: SegmentLabel
                    let position: Int
                    let distanceM: Int
                    let timeMs: Int
                    let splitMs: Int?
                    let rate: Double?
                    let monitorPhotoPath: String?
                    let screenPhotoPaths: [String]?
                    let wasEdited: Bool?
                    let isInterval: Bool?
                    let repTimesMs: [Int]?
                    let repDistancesM: [Int]?
                    let repRates: [Int]?
                    enum CodingKeys: String, CodingKey {
                        case id, label, position
                        case screenPhotoPaths = "screen_photo_paths"
                        case wasEdited = "was_edited"
                        case isInterval = "is_interval"
                        case repTimesMs = "rep_times_ms"
                        case repDistancesM = "rep_distances_m"
                        case repRates = "rep_rates"
                        case distanceM = "distance_m"
                        case timeMs = "time_ms"
                        case splitMs = "split_ms"
                        case rate
                        case monitorPhotoPath = "monitor_photo_path"
                    }
                }

                struct PhotoRow: Decodable {
                    let position: Int
                    let path: String
                }

                let userId: UUID
                let type: SessionType
                let caption: String?
                let workoutLabel: String?
                let sessionPhotos: [PhotoRow]?
                let totalDistanceM: Int
                let totalTimeMs: Int
                let avgSplitMs: Int?
                let avgRate: Double?
                let photoVerified: Bool
                let loggedLate: Bool
                let isPrivate: Bool
                let postedAt: Date
                let author: AuthorRow
                let segments: [SegmentRow]

                enum CodingKeys: String, CodingKey {
                    case userId = "user_id"
                    case type, caption
                    case workoutLabel = "workout_label"
                    case sessionPhotos = "session_photos"
                    case totalDistanceM = "total_distance_m"
                    case totalTimeMs = "total_time_ms"
                    case avgSplitMs = "avg_split_ms"
                    case avgRate = "avg_rate"
                    case photoVerified = "photo_verified"
                    case loggedLate = "logged_late"
                    case isPrivate = "is_private"
                    case postedAt = "posted_at"
                    case author = "profiles"
                    case segments
                }
            }

            let row: SessionRow = try await SupabaseService.shared
                .from("sessions")
                .select("""
                user_id, type, caption, workout_label, total_distance_m, total_time_ms, avg_split_ms, avg_rate, \
                photo_verified, logged_late, is_private, posted_at, \
                profiles!sessions_user_id_fkey(id, display_name, category, gender, clubs(*)), \
                segments(id, label, position, distance_m, time_ms, split_ms, rate, monitor_photo_path, screen_photo_paths, was_edited, is_interval, rep_times_ms, rep_distances_m, rep_rates), \
                session_photos(position, path)
                """)
                .eq("id", value: sessionId)
                .single()
                .execute()
                .value

            author = Author(id: row.author.id, displayName: row.author.displayName, category: row.author.category, gender: row.author.gender, club: row.author.club?.name)
            type = row.type
            caption = row.caption
            totalDistanceM = row.totalDistanceM
            totalTimeMs = row.totalTimeMs
            avgSplitMs = row.avgSplitMs
            avgRate = row.avgRate
            photoVerified = row.photoVerified
            loggedLate = row.loggedLate
            postedAt = row.postedAt
            segments = row.segments
                .sorted { $0.position < $1.position }
                .map { DetailSegment(id: $0.id, label: $0.label, position: $0.position, distanceM: $0.distanceM, timeMs: $0.timeMs, splitMs: $0.splitMs, rate: $0.rate, monitorPhotoPath: $0.monitorPhotoPath, screenPhotoPaths: $0.screenPhotoPaths ?? [], wasEdited: $0.wasEdited ?? false, reps: FeedRep.make(isInterval: $0.isInterval, timesMs: $0.repTimesMs, distancesM: $0.repDistancesM, rates: $0.repRates, pieceDistanceM: $0.distanceM, pieceTimeMs: $0.timeMs)) }
            isOwnPost = row.userId == userId
            isPrivate = row.isPrivate
            workoutLabel = row.workoutLabel
            galleryPaths = (row.sessionPhotos ?? []).sorted { $0.position < $1.position }.map(\.path)

            async let photos: Void = fetchPhotoURLs(authorId: row.userId)
            async let banner = Self.loadTestBanner(sessionId: sessionId, authorId: row.userId)
            async let reactionSummaries = Self.loadReactions(sessionId: sessionId, viewerId: userId)
            async let commentList: Void = thread.load()
            async let following: FollowState = row.userId == userId ? .notFollowing : FollowService.state(to: row.userId)
            async let followsBack: Bool = row.userId == userId ? false : FollowService.isFollowedBy(row.userId)
            async let authorStreak: Int = Self.fetchStreak(userId: row.userId)
            let postId = sessionId
            async let readOnly: Set<UUID> = row.userId == userId ? [] : CoachingService.readOnlyPosts(among: [postId])

            let (_, bannerResult, reactionsResult, _, followingResult, followsBackResult, authorStreakResult) = try await (photos, banner, reactionSummaries, commentList, following, followsBack, authorStreak)
            testBanner = bannerResult
            reactions = reactionsResult
            followState = followingResult
            authorFollowsViewer = followsBackResult
            authorStreakDays = authorStreakResult
            canInteract = await readOnly.isEmpty
            // Best-effort: without the tags table yet, the post simply has no "with …" line.
            tags = ((try? await TagService.tags(of: [sessionId])) ?? [:])[sessionId] ?? []
            if isOwnPost { await loadPoster(viewerId: userId) }

            subscribeRealtime()
            errorMessage = nil
        } catch {
            print("Post detail load failed (\(sessionId)): \(error)")
            errorMessage = error.localizedDescription
        }
    }

    func stop() {
        thread.stop()
        guard let realtimeChannel else { return }
        self.realtimeChannel = nil
        Task { await SupabaseService.shared.removeChannel(realtimeChannel) }
    }

    /// The tag on a piece: the Main piece shows the workout label ("UT2",
    /// "2k test") instead of "MAIN", as in the prototype.
    func badgeText(for segment: DetailSegment) -> String {
        if segment.label == .main, let workoutLabel {
            return workoutLabel.uppercased()
        }
        return segment.label.rawValue.uppercased()
    }

    /// Photographed and with any number changed from what its photos read: the post says EDITED.
    var isEdited: Bool { photoVerified && segments.contains(where: \.wasEdited) }

    /// Every photo of the post in the order the viewer pages through them: each piece's screens in
    /// workout order, then the extra photos, then the selfie (user, 2026-12-11: every photo kept,
    /// "for evidence purposes", and each can be opened and zoomed).
    var allPhotos: [PostPhoto] {
        var photos: [PostPhoto] = []
        for segment in segments {
            let paths = segment.photoPaths
            for (index, path) in paths.enumerated() {
                let name = badgeText(for: segment)
                let caption = paths.count > 1 ? "\(name) · \(index + 1) OF \(paths.count)" : name
                photos.append(PostPhoto(path: path, bucket: "monitors", caption: caption))
            }
        }
        photos += galleryPaths.map { PostPhoto(path: $0, bucket: "monitors", caption: nil) }
        if selfieURL != nil {
            photos.append(PostPhoto(path: FeedViewModel.selfiePath(userId: author?.id ?? UUID(), sessionId: sessionId),
                                    bucket: "selfies", caption: nil))
        }
        return photos
    }

    /// The link a post photo is shown from.
    func url(for photo: PostPhoto) -> URL? {
        photo.bucket == "selfies" ? selfieURL : monitorURLs[photo.path]
    }

    /// The photos the big photo swipes through (user, 2026-12-13): every screen of every piece, in
    /// workout order, then the extra photos. The selfie isn't a page: it stays the inset on the first
    /// photo, tapped to swap with it.
    var pagerPhotos: [PostPhoto] {
        allPhotos.filter { $0.bucket == "monitors" }
    }

    // MARK: - Photos

    @MainActor
    private func fetchPhotoURLs(authorId: UUID) async {
        let monitorPaths = segments.flatMap(\.photoPaths) + galleryPaths
        async let monitors = Self.signURLs(bucket: "monitors", paths: monitorPaths)
        async let selfies = Self.signURLs(bucket: "selfies", paths: [FeedViewModel.selfiePath(userId: authorId, sessionId: sessionId)])
        let (monitorResults, selfieResults) = await (monitors, selfies)
        for (path, url) in monitorResults { monitorURLs[path] = url }
        selfieURL = selfieResults.first?.1
    }

    private static func signURLs(bucket: String, paths: [String]) async -> [(String, URL)] {
        guard !paths.isEmpty else { return [] }
        guard let results = try? await SupabaseService.shared.storage.from(bucket).createSignedURLs(paths: paths, expiresIn: 3600) else { return [] }
        return results.compactMap { result in
            switch result {
            case .success(let path, let signedURL): (path, signedURL)
            case .failure: nil
            }
        }
    }

    // MARK: - Streak

    /// One user's `daily_totals`, unfiltered — the walk can legitimately
    /// reach back up to 730 days — fed into `StreakCalculator.streak(...)`.
    /// Best-effort: an empty result (network hiccup) just reads back as no
    /// streak rather than failing the whole post load.
    private static func fetchStreak(userId: UUID) async -> Int {
        struct Row: Decodable {
            let day: String
            let sessionCount: Int
            enum CodingKeys: String, CodingKey { case day; case sessionCount = "session_count" }
        }
        guard let rows: [Row] = try? await SupabaseService.shared
            .from("daily_totals")
            .select("day, session_count")
            .eq("user_id", value: userId)
            .gte("day", value: StreakCalculator.earliestRelevantDay())
            .execute()
            .value
        else { return 0 }
        let activeDays = Set(rows.filter { $0.sessionCount > 0 }.map(\.day))
        return StreakCalculator.streak(activeDays: activeDays)
    }

    // MARK: - Gold test-result banner

    private static func loadTestBanner(sessionId: UUID, authorId: UUID) async throws -> TestBanner? {
        struct TestRow: Decodable {
            let distanceKey: String
            let distanceM: Int
            let timeMs: Int
            let genderAtTime: RowerGender
            let categoryAtTime: RowerCategory
            enum CodingKeys: String, CodingKey {
                case distanceKey = "distance_key"
                case distanceM = "distance_m"
                case timeMs = "time_ms"
                case genderAtTime = "gender_at_time"
                case categoryAtTime = "category_at_time"
            }
        }

        let matches: [TestRow] = try await SupabaseService.shared
            .from("test_results")
            .select("distance_key, distance_m, time_ms, gender_at_time, category_at_time")
            .eq("session_id", value: sessionId)
            .execute()
            .value
        guard let thisResult = matches.first else { return nil }

        // Everything else at once: which test it is (a standard test is known here; a club's
        // own needs a lookup, decision 28), the author's other results for it, and the two
        // boards the rank is read from.
        let standard = StandardTest.all.first { $0.key == thisResult.distanceKey }
        nonisolated struct OwnRow: Decodable {
            let distanceM: Int
            let timeMs: Int
            enum CodingKeys: String, CodingKey { case distanceM = "distance_m"; case timeMs = "time_ms" }
        }
        let key = thisResult.distanceKey
        async let clubTestLookup: StandardTest? = standard == nil
            ? (try? await ClubTestService.test(forKey: key))?.asTest
            : nil
        async let ownRequest: [OwnRow] = SupabaseService.shared
            .from("test_results")
            .select("distance_m, time_ms")
            .eq("user_id", value: authorId)
            .eq("distance_key", value: key)
            .execute()
            .value
        async let overallRequest = boardRows(distanceKey: key, gender: thisResult.genderAtTime, category: nil)
        async let categoryRequest = boardRows(distanceKey: key, gender: thisResult.genderAtTime, category: thisResult.categoryAtTime)
        let (clubTest, ownResults, overallRows, categoryRows) = try await (clubTestLookup, ownRequest, overallRequest, categoryRequest)
        guard let test = standard ?? clubTest else { return nil }

        let ownBest = test.isDurationBased ? ownResults.map(\.distanceM).max() : ownResults.map(\.timeMs).min()
        let isPersonalBest = test.isDurationBased ? ownBest == thisResult.distanceM : ownBest == thisResult.timeMs

        let genderWord = thisResult.genderAtTime == .male ? "men" : "women"
        let categoryLabel = "\(thisResult.categoryAtTime.rawValue) \(genderWord)"

        return TestBanner(
            distanceLabel: test.label,
            // Duration tests: distance covered, unit-aware. Distance tests:
            // total time taken to finish — elapsed time, not a split.
            valueLabel: test.isDurationBased ? thisResult.distanceM.formattedMetres : thisResult.timeMs.formattedDurationMs,
            isPersonalBest: isPersonalBest,
            overallRank: rank(of: authorId, in: overallRows, isDurationBased: test.isDurationBased),
            categoryLabel: categoryLabel,
            categoryRank: rank(of: authorId, in: categoryRows, isDurationBased: test.isDurationBased)
        )
    }

    nonisolated struct BoardRow: Decodable {
        let userId: UUID
        let distanceM: Int
        let timeMs: Int
        enum CodingKeys: String, CodingKey { case userId = "user_id"; case distanceM = "distance_m"; case timeMs = "time_ms" }
    }

    /// Every result for `distanceKey` among rowers of `gender` (and, if given, `category`).
    private static func boardRows(distanceKey: String, gender: RowerGender, category: RowerCategory?) async throws -> [BoardRow] {
        var query = SupabaseService.shared
            .from("test_results")
            .select("user_id, distance_m, time_ms")
            .eq("distance_key", value: distanceKey)
            .eq("gender_at_time", value: gender.rawValue)
        if let category { query = query.eq("category_at_time", value: category.rawValue) }
        return try await query.execute().value
    }

    /// 1-based rank of `userId` on a board — best result per rower only, same reduction rule as
    /// the test leaderboard (task 14).
    nonisolated static func rank(of userId: UUID, in rows: [BoardRow], isDurationBased: Bool) -> Int? {
        var bestByUser: [UUID: BoardRow] = [:]
        for row in rows {
            guard let existing = bestByUser[row.userId] else { bestByUser[row.userId] = row; continue }
            let isBetter = isDurationBased ? row.distanceM > existing.distanceM : row.timeMs < existing.timeMs
            if isBetter { bestByUser[row.userId] = row }
        }
        let orderedIds = bestByUser.values
            .sorted { isDurationBased ? $0.distanceM > $1.distanceM : $0.timeMs < $1.timeMs }
            .map(\.userId)
        return orderedIds.firstIndex(of: userId).map { $0 + 1 }
    }

    // MARK: - Reactions

    private static func loadReactions(sessionId: UUID, viewerId: UUID) async throws -> [ReactionSummary] {
        struct Row: Decodable {
            let userId: UUID
            let kind: String
            enum CodingKeys: String, CodingKey { case userId = "user_id"; case kind }
        }
        let rows: [Row] = try await SupabaseService.shared
            .from("reactions")
            .select("user_id, kind")
            .eq("session_id", value: sessionId)
            .execute()
            .value
        return summarize(rows.map { ($0.kind, $0.userId) }, viewerId: viewerId)
    }

    private static func summarize(_ rows: [(kind: String, userId: UUID)], viewerId: UUID) -> [ReactionSummary] {
        var counts: [String: Int] = [:]
        var mine: Set<String> = []
        for row in rows {
            counts[row.kind, default: 0] += 1
            if row.userId == viewerId { mine.insert(row.kind) }
        }
        let extraPresent = counts.keys.filter { !coreReactionKinds.contains($0) }
        let kinds = coreReactionKinds + extraPresent.sorted()
        return kinds.map { ReactionSummary(kind: $0, count: counts[$0] ?? 0, reactedByMe: mine.contains($0)) }
    }

    @MainActor
    func toggleReaction(kind: String) async {
        guard let userId = ownUserId else { return }
        let isReacted = reactions.first { $0.kind == kind }?.reactedByMe ?? false

        // Optimistic local update — the realtime echo of our own write
        // arrives moments later and is a no-op against state already applied.
        applyReactionChange(kind: kind, userId: userId, isInsert: !isReacted)

        do {
            if isReacted {
                try await SupabaseService.shared
                    .from("reactions")
                    .delete()
                    .eq("session_id", value: sessionId)
                    .eq("user_id", value: userId)
                    .eq("kind", value: kind)
                    .execute()
            } else {
                try await SupabaseService.shared
                    .from("reactions")
                    .insert(Reaction(sessionId: sessionId, userId: userId, kind: kind, createdAt: Date()))
                    .execute()
            }
        } catch {
            // Roll back the optimistic change on failure.
            applyReactionChange(kind: kind, userId: userId, isInsert: isReacted)
            errorMessage = error.localizedDescription
        }
    }

    @MainActor
    private func applyReactionChange(kind: String, userId: UUID, isInsert: Bool) {
        if let index = reactions.firstIndex(where: { $0.kind == kind }) {
            reactions[index].count = max(0, reactions[index].count + (isInsert ? 1 : -1))
            if userId == ownUserId { reactions[index].reactedByMe = isInsert }
        } else if isInsert {
            reactions.append(ReactionSummary(kind: kind, count: 1, reactedByMe: userId == ownUserId))
        }
    }

    // MARK: - Follow

    /// Follow, request, unfollow or cancel a request — one tap, whichever
    /// applies to the current state. Not optimistic: for a private author
    /// the result is `requested`, not `following`, and only the database
    /// knows which, so the button shows the real outcome.
    @MainActor
    func toggleFollow() async {
        guard let authorId = author?.id, !isOwnPost, !isFollowBusy else { return }
        isFollowBusy = true
        defer { isFollowBusy = false }
        do {
            switch followState {
            case .notFollowing:
                followState = try await FollowService.follow(authorId)
            case .following, .requested:
                try await FollowService.unfollow(authorId)
                followState = .notFollowing
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    // MARK: - Blocking and reporting (task 17)

    /// Blocking the author from a post, per the task's own wording — there
    /// isn't a separate "other rower's profile" screen yet to block from
    /// there too. Feed exclusion is enforced by `FeedViewModel`'s query,
    /// not here.
    var isDeleting = false
    var deleteError: String?

    /// Deletes this post, your own only (decision 63); true when it's gone.
    @MainActor
    func deletePost() async -> Bool {
        guard isOwnPost else { return false }
        isDeleting = true
        defer { isDeleting = false }
        do {
            try await SessionService.delete(sessionId)
            return true
        } catch {
            deleteError = error.localizedDescription
            return false
        }
    }

    // MARK: - Private posts (decision 106)

    /// Only you can see this post (it's yours): it's off the leaderboards and hidden from everyone else.
    var isPrivate = false
    var isChangingPrivacy = false
    var privacyError: String?

    /// Makes your own post private, or visible again.
    @MainActor
    func setPrivate(_ makePrivate: Bool) async {
        guard isOwnPost, !isChangingPrivacy else { return }
        isChangingPrivacy = true
        defer { isChangingPrivacy = false }
        do {
            try await SessionService.setPrivate(sessionId, makePrivate)
            isPrivate = makePrivate
        } catch {
            privacyError = error.localizedDescription
        }
    }

    // MARK: - Rowing in turns (decision 112)

    /// Who posted this for you, when someone else did (rowing in turns): your own post, made from
    /// their upload. Nil on a post you made yourself.
    var postedForYouBy: String?
    var isPostedForYou: Bool { isOwnPost && postedForYouBy != nil }

    /// Best-effort, apart from the post itself: before the rowing-in-turns migration there's no
    /// `posted_by`, and the post simply shows no banner.
    @MainActor
    private func loadPoster(viewerId: UUID) async {
        struct Row: Decodable {
            struct Poster: Decodable {
                let displayName: String
                enum CodingKeys: String, CodingKey { case displayName = "display_name" }
            }
            let postedBy: UUID?
            let poster: Poster?
            enum CodingKeys: String, CodingKey {
                case postedBy = "posted_by"
                case poster
            }
        }
        let row: Row? = try? await SupabaseService.shared
            .from("sessions")
            .select("posted_by, poster:profiles!sessions_posted_by_fkey(display_name)")
            .eq("id", value: sessionId)
            .single()
            .execute()
            .value
        guard let row, let postedBy = row.postedBy, postedBy != viewerId else {
            postedForYouBy = nil
            return
        }
        postedForYouBy = row.poster?.displayName ?? "a rower you rowed with"
    }

    // MARK: - Crew tags (decision 90)

    /// The viewer is tagged on someone else's post: they can take themselves off.
    var isTaggedHere: Bool { !isOwnPost && tags.contains { $0.userId == ownUserId } }

    @MainActor
    func loadClubmates() async {
        guard isOwnPost, clubmates.isEmpty, !isLoadingClubmates else { return }
        isLoadingClubmates = true
        defer { isLoadingClubmates = false }
        clubmates = (try? await TagService.clubmates()) ?? []
    }

    /// The author's new choice of who they trained with; anyone ticked before stays in order.
    @MainActor
    func saveTags(_ ids: Set<UUID>) async {
        guard isOwnPost else { return }
        let kept = tags.map(\.userId).filter { ids.contains($0) }
        let added = clubmates.map(\.id).filter { ids.contains($0) && !kept.contains($0) }
        do {
            try await TagService.set(kept + added, on: sessionId)
            await reloadTags()
            tagError = nil
        } catch {
            tagError = "Couldn’t change who you trained with. \(error.localizedDescription)"
        }
    }

    /// Takes the viewer off this post.
    @MainActor
    func removeMe() async {
        do {
            try await TagService.removeMe(from: sessionId)
            await reloadTags()
            tagError = nil
        } catch {
            tagError = "Couldn’t remove you. \(error.localizedDescription)"
        }
    }

    @MainActor
    private func reloadTags() async {
        tags = ((try? await TagService.tags(of: [sessionId])) ?? [:])[sessionId] ?? []
        NotificationCenter.default.post(name: .tagsChanged, object: sessionId)
    }

    @MainActor
    func blockAuthor() async {
        guard let userId = ownUserId, let authorId = author?.id, !isOwnPost else { return }
        do {
            try await SupabaseService.shared
                .from("blocks")
                .insert(Block(blockerId: userId, blockedId: authorId, createdAt: Date()))
                .execute()
            isBlocked = true
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    @MainActor
    func reportPost(reason: String) async -> Bool {
        guard let userId = ownUserId else { return false }
        do {
            try await SupabaseService.shared
                .from("reports")
                .insert(Report(id: UUID(), reporterId: userId, sessionId: sessionId, commentId: nil, reason: reason, status: "open", createdAt: Date()))
                .execute()
            return true
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
    }

    // MARK: - Realtime

    /// New reactions from anyone (including another device signed into this
    /// same account) arrive here without a manual refresh — task 16's own
    /// verify step. A reaction echo of this client's own write lands on state
    /// the optimistic update already applied. Comments are `thread`'s job.
    @MainActor
    private func subscribeRealtime() {
        // One channel at a time, remembered before it subscribes: leaving the screen while it was
        // still subscribing, or loading again, used to leave a channel open for good.
        guard realtimeChannel == nil else { return }
        let channel = SupabaseService.shared.channel("post-detail-\(sessionId.uuidString)")
        realtimeChannel = channel

        let reactionInserts = channel.postgresChange(InsertAction.self, schema: "public", table: "reactions", filter: .eq("session_id", value: sessionId))
        let reactionDeletes = channel.postgresChange(DeleteAction.self, schema: "public", table: "reactions", filter: .eq("session_id", value: sessionId))

        Task {
            try? await channel.subscribeWithError()

            Task { [weak self] in
                for await insertion in reactionInserts {
                    guard let self, let reaction = try? insertion.decodeRecord(as: Reaction.self, decoder: AnyJSON.decoder) else { continue }
                    guard reaction.userId != self.ownUserId else { continue } // already applied optimistically
                    self.applyReactionChange(kind: reaction.kind, userId: reaction.userId, isInsert: true)
                }
            }
            Task { [weak self] in
                for await deletion in reactionDeletes {
                    guard let self, let reaction = try? deletion.decodeOldRecord(as: Reaction.self, decoder: AnyJSON.decoder) else { continue }
                    guard reaction.userId != self.ownUserId else { continue }
                    self.applyReactionChange(kind: reaction.kind, userId: reaction.userId, isInsert: false)
                }
            }
        }
    }
}
