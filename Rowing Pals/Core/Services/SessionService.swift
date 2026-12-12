//
//  SessionService.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Deleting your own post (decision 63): `delete_session` takes it off that day's totals and
/// deletes it with everything hanging off it (docs/migrations/2026-10-15-delete-posts.sql), then
/// its photo files go from Storage. Everyone's feed, your profile and the leaderboards stop
/// showing it; a test result it set goes, so an earlier best is your PB again.
enum SessionService {
    /// The confirmation's message, wherever a post is deleted from.
    static let deleteWarning = "Its photos, splits, any test result, reactions and comments go too, and its metres come off your totals. This can't be undone."

    /// Makes your own post private, or visible again (decision 106). While it's private only you
    /// can see it — not followers, clubmates or a coach — and its metres and any test result are off
    /// the leaderboards; your own totals, streak and PBs still count it
    /// (docs/migrations/2026-11-17-private-posts.sql).
    static func setPrivate(_ sessionId: UUID, _ isPrivate: Bool) async throws {
        struct Params: Encodable { let p_session: UUID; let p_private: Bool }
        try await SupabaseService.shared
            .rpc("set_session_private", params: Params(p_session: sessionId, p_private: isPrivate))
            .execute()
        NotificationCenter.default.post(name: .sessionPrivacyChanged, object: sessionId)
    }

    /// The paths inside `<userId>/`, the only ones the signed-in rower may remove.
    static func ownPhotoPaths(_ paths: [String], userId: UUID) -> [String] {
        let prefix = "\(userId.uuidString.lowercased())/"
        return paths.filter { $0.hasPrefix(prefix) && !$0.split(separator: "/").contains("..") }
    }

    static func delete(_ sessionId: UUID) async throws {
        struct Params: Encodable { let p_session: UUID }
        let monitorPaths: [String] = try await SupabaseService.shared
            .rpc("delete_session", params: Params(p_session: sessionId))
            .execute().value
        NotificationCenter.default.post(name: .sessionDeleted, object: sessionId)

        // The post is gone either way; a file left behind is invisible and harmless, so this is
        // best-effort.
        let userId = try? await SupabaseService.shared.auth.session.user.id
        // Only files in your own folder can be removed. A post made for you by someone you rowed in
        // turns with uses their photos, in their folder: when yours was the last post using one,
        // it stays until they delete their account, which clears their whole folder.
        let ownPaths = userId.map { id in Self.ownPhotoPaths(monitorPaths, userId: id) } ?? []
        if !ownPaths.isEmpty {
            _ = try? await SupabaseService.shared.storage.from("monitors").remove(paths: ownPaths)
        }
        if let userId {
            let selfie = "\(userId.uuidString.lowercased())/\(sessionId.uuidString.lowercased()).jpg"
            _ = try? await SupabaseService.shared.storage.from("selfies").remove(paths: [selfie])
        }
    }
}
