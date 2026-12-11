//
//  StorageService.swift
//  Rowing Pals
//

import Foundation
import Supabase

enum StorageService {
    /// Uploads JPEG data for a session's one-per-session photo — the
    /// `selfies` front shot — at `userID/sessionID.jpg`. A session has
    /// exactly one selfie no matter how many monitor photos it has (task
    /// 10 adds multiple), so it doesn't need a position in its path.
    static func uploadSessionPhoto(_ data: Data, bucket: String, userId: UUID, sessionId: UUID) async throws {
        // Swift's UUID.uuidString is uppercase; Postgres's auth.uid()::text
        // is lowercase. The storage RLS policies compare them as exact
        // strings, so an uppercase path can never match theirs.
        let path = "\(userId.uuidString.lowercased())/\(sessionId.uuidString.lowercased()).jpg"
        try await SupabaseService.shared.storage
            .from(bucket)
            .upload(path, data: data, options: FileOptions(contentType: "image/jpeg"))
    }

    /// Uploads one segment's monitor photo to `monitors`, nested under the
    /// session by its position — a session can have several (task 10's
    /// "+ Add another photo"), so unlike the selfie these can't share a bare
    /// `sessionID.jpg` path. Returns the path to store on the segment's
    /// `monitor_photo_path` column.
    static func uploadSegmentPhoto(_ data: Data, userId: UUID, sessionId: UUID, position: Int) async throws -> String {
        let path = segmentPhotoPath(userId: userId, sessionId: sessionId, position: position)
        try await SupabaseService.shared.storage
            .from("monitors")
            .upload(path, data: data, options: FileOptions(contentType: "image/jpeg"))
        return path
    }

    /// Uploads a next screen of a segment's workout (screen 1 onwards; the first photo is
    /// `uploadSegmentPhoto`'s) as `<position>-<screen>.jpg` beside it. Returns the path to store in
    /// `segments.screen_photo_paths`.
    static func uploadSegmentScreen(_ data: Data, userId: UUID, sessionId: UUID, position: Int, screen: Int) async throws -> String {
        let path = segmentScreenPath(userId: userId, sessionId: sessionId, position: position, screen: screen)
        try await SupabaseService.shared.storage
            .from("monitors")
            .upload(path, data: data, options: FileOptions(contentType: "image/jpeg"))
        return path
    }

    /// Where `uploadSegmentPhoto` puts a segment's first photo: `<user>/<session>/<position>.jpg`.
    static func segmentPhotoPath(userId: UUID, sessionId: UUID, position: Int) -> String {
        "\(userId.uuidString.lowercased())/\(sessionId.uuidString.lowercased())/\(position).jpg"
    }

    /// Where `uploadSegmentScreen` puts a next screen: `<user>/<session>/<position>-<screen>.jpg`.
    static func segmentScreenPath(userId: UUID, sessionId: UUID, position: Int, screen: Int) -> String {
        "\(userId.uuidString.lowercased())/\(sessionId.uuidString.lowercased())/\(position)-\(screen).jpg"
    }

    /// Uploads one extra gallery photo (the review screen's photo strip) to
    /// `monitors` under the session, as `gallery-<index>.jpg`, so it can't
    /// collide with a segment's `<position>.jpg`. It sits in the owner's
    /// folder, so the existing upload and read policies already cover it.
    /// Returns the path to store in `session_photos.path`.
    static func uploadGalleryPhoto(_ data: Data, userId: UUID, sessionId: UUID, index: Int) async throws -> String {
        let path = "\(userId.uuidString.lowercased())/\(sessionId.uuidString.lowercased())/gallery-\(index).jpg"
        try await SupabaseService.shared.storage
            .from("monitors")
            .upload(path, data: data, options: FileOptions(contentType: "image/jpeg"))
        return path
    }

    /// A photo added while editing a post (decision 119): a new name in the post's own folder, so
    /// it never overwrites a photo the post (or another) still uses. Returns its path.
    static func uploadEditedPhoto(_ data: Data, userId: UUID, sessionId: UUID) async throws -> String {
        let path = "\(userId.uuidString.lowercased())/\(sessionId.uuidString.lowercased())/edit-\(UUID().uuidString.lowercased()).jpg"
        try await SupabaseService.shared.storage
            .from("monitors")
            .upload(path, data: data, options: FileOptions(contentType: "image/jpeg"))
        return path
    }
}
