//
//  ViewerContext.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Who the signed-in rower is — name, gender, level, club, clubmates and who they follow —
/// fetched once and shared by every screen, instead of each screen asking the database again
/// before it can ask for what it shows. One round for the profile and follows together, one
/// for the clubmates.
///
/// Refetched when it may have changed: joining or leaving a club (`postRowerClubChanged()`),
/// following or unfollowing, editing the profile, signing in or out, a pull to refresh, and in
/// any case after `maxAge`, so a follow request someone accepts elsewhere still shows up.
final class ViewerContext {
    struct Snapshot: Equatable {
        let userId: UUID
        let displayName: String
        /// Their @username (decision 85); nil until they choose one.
        let username: String?
        /// The database has usernames and this account hasn't chosen one: the app asks for it.
        let needsUsername: Bool
        let gender: RowerGender?
        let category: RowerCategory
        let clubId: UUID?
        let clubName: String?
        /// The club carries the verified tag (decision 98).
        var clubIsVerified: Bool = false
        let clubRole: ClubRole
        /// Coaches their club (decision 39).
        let isCoach: Bool
        /// False for a coach-only account (decision 34).
        let isRower: Bool
        /// Stroke, bow, both or cox; a cox sees every published boat (decision 131).
        var side: RowingSide?
        /// Everyone in the viewer's club, the viewer included; empty without a club.
        let clubmateIds: [UUID]
        /// Accepted follows only — a pending request is not a follow.
        let followingIds: [UUID]
        /// Coach-only accounts among the clubmates and follows: never on a leaderboard.
        let nonRowerIds: Set<UUID>
    }

    static let shared = ViewerContext()

    static let maxAge: Duration = .seconds(120)

    private var snapshot: Snapshot?
    private var fetchedAt: ContinuousClock.Instant?
    private var inFlight: Task<Snapshot, Error>?
    /// Bumped by `invalidate()`, so a fetch that started before it can't store stale data.
    private var generation = 0

    private init() {}

    /// The current snapshot, fetching it if there is none or it's older than `maxAge`.
    /// Concurrent callers share one fetch.
    func current() async throws -> Snapshot {
        if let snapshot, let fetchedAt, ContinuousClock.now - fetchedAt < Self.maxAge {
            return snapshot
        }
        if let inFlight { return try await inFlight.value }
        let startedGeneration = generation
        let task = Task { try await Self.fetch() }
        inFlight = task
        defer { if generation == startedGeneration { inFlight = nil } }
        let fresh = try await task.value
        if generation == startedGeneration {
            snapshot = fresh
            fetchedAt = .now
        }
        return fresh
    }

    /// Forgets the snapshot; the next `current()` fetches a new one.
    func invalidate() {
        generation += 1
        snapshot = nil
        fetchedAt = nil
        inFlight = nil
    }

    nonisolated private struct MemberRow: Decodable {
        let id: UUID
        let isRower: Bool?
        enum CodingKeys: String, CodingKey {
            case id
            case isRower = "is_rower"
        }
    }

    private static func clubmates(of clubId: UUID?) async throws -> [MemberRow] {
        guard let clubId else { return [] }
        return try await SupabaseService.shared
            .from("profiles").select("id, is_rower").eq("club_id", value: clubId).execute().value
    }

    private static func coachOnly(among ids: [UUID]) async throws -> [MemberRow] {
        guard !ids.isEmpty else { return [] }
        return try await SupabaseService.shared
            .from("profiles").select("id, is_rower").in("id", values: ids).eq("is_rower", value: false)
            .execute().value
    }

    private static func fetch() async throws -> Snapshot {
        let userId = try await SupabaseService.shared.auth.session.user.id

        nonisolated struct ProfileRow: Decodable {
            typealias Club = ClubNameRef
            let displayName: String
            /// Absent before docs/migrations/2026-10-18-usernames.sql.
            let username: String?
            let gender: RowerGender?
            let category: RowerCategory
            let clubId: UUID?
            let clubRole: ClubRole?
            let isCoach: Bool?
            let isRower: Bool?
            let side: RowingSide?
            let club: Club?
            enum CodingKeys: String, CodingKey {
                case displayName = "display_name"
                case username
                case gender, category
                case clubId = "club_id"
                case clubRole = "club_role"
                case isCoach = "is_coach"
                case isRower = "is_rower"
                case side
                case club = "clubs"
            }
            /// Whether the database has usernames yet (the column is there, even if empty).
            let hasUsernameColumn: Bool

            init(from decoder: Decoder) throws {
                let c = try decoder.container(keyedBy: CodingKeys.self)
                displayName = try c.decode(String.self, forKey: .displayName)
                hasUsernameColumn = c.contains(.username)
                username = try c.decodeIfPresent(String.self, forKey: .username)
                gender = try c.decodeIfPresent(RowerGender.self, forKey: .gender)
                category = try c.decode(RowerCategory.self, forKey: .category)
                clubId = try c.decodeIfPresent(UUID.self, forKey: .clubId)
                clubRole = try c.decodeIfPresent(ClubRole.self, forKey: .clubRole)
                isCoach = try c.decodeIfPresent(Bool.self, forKey: .isCoach)
                isRower = try c.decodeIfPresent(Bool.self, forKey: .isRower)
                side = try? c.decodeIfPresent(RowingSide.self, forKey: .side)
                club = try c.decodeIfPresent(Club.self, forKey: .club)
            }
        }
        nonisolated struct FollowRow: Decodable {
            let followeeId: UUID
            enum CodingKeys: String, CodingKey { case followeeId = "followee_id" }
        }
        async let profileRow: ProfileRow = SupabaseService.shared
            .from("profiles")
            // Every column, so a column a migration hasn't added yet (username) is just absent.
            .select("*, clubs(*)")
            .eq("id", value: userId)
            .single()
            .execute()
            .value
        async let followRows: [FollowRow] = SupabaseService.shared
            .from("follows")
            .select("followee_id")
            .eq("follower_id", value: userId)
            .eq("status", value: "accepted")
            .execute()
            .value
        let (profile, follows) = try await (profileRow, followRows)

        // The clubmates, and which of the people followed are coach-only, at once.
        let followingIds = follows.map(\.followeeId)
        async let memberRows = clubmates(of: profile.clubId)
        async let followedCoachRows = coachOnly(among: followingIds)
        let (members, followedCoaches) = try await (memberRows, followedCoachRows)
        let clubmateIds = members.map(\.id)
        let nonRowerIds = Set((members + followedCoaches).filter { $0.isRower == false }.map(\.id))

        return Snapshot(
            userId: userId,
            displayName: profile.displayName,
            username: profile.username,
            needsUsername: profile.hasUsernameColumn && profile.username == nil,
            gender: profile.gender,
            category: profile.category,
            clubId: profile.clubId,
            clubName: profile.club?.name,
            clubIsVerified: profile.club?.isVerified ?? false,
            clubRole: profile.clubRole ?? .member,
            isCoach: profile.isCoach ?? false,
            isRower: profile.isRower ?? true,
            side: profile.side,
            clubmateIds: clubmateIds,
            followingIds: followingIds,
            nonRowerIds: nonRowerIds
        )
    }
}
