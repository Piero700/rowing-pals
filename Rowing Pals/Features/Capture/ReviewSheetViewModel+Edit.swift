//
//  ReviewSheetViewModel+Edit.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Edit post (decision 119, user 2026-12-11): "a screen similar to the post one but it says save
/// post instead of post session". The post is loaded back onto Review — its pieces with their
/// photos, reps and splits, its extra photos, caption, zone, effort, who can see it, who it was
/// rowed with, the leaderboards switch and the erg event — and saved in one go by the database's
/// `edit_session()` (docs/migrations/2026-12-11-edit-posts.sql).
extension ReviewSheetViewModel {
    /// The post as stored, for loading it back.
    nonisolated private struct StoredSession: Decodable {
        let userId: UUID
        let postedBy: UUID?
        let caption: String?
        let visibility: PostVisibility
        let zone: String?
        let rpe: Double?
        let workoutLabel: String?
        let isRanked: Bool?
        let ergEventId: UUID?
        let photoVerified: Bool
        let segments: [StoredSegment]
        let photos: [StoredPhoto]

        enum CodingKeys: String, CodingKey {
            case userId = "user_id"
            case postedBy = "posted_by"
            case caption, visibility, zone, rpe
            case workoutLabel = "workout_label"
            case isRanked = "is_ranked"
            case ergEventId = "erg_event_id"
            case photoVerified = "photo_verified"
            case segments
            case photos = "session_photos"
        }
    }

    nonisolated private struct StoredSegment: Decodable {
        let id: UUID
        let label: SegmentLabel
        let position: Int
        let distanceM: Int
        let timeMs: Int
        let rate: Double?
        let monitorPhotoPath: String?
        let screenPhotoPaths: [String]?
        let ocrConfidence: Double?
        let wasEdited: Bool
        let repDistanceM: Int?
        let splits500Ms: [Int]?
        let isInterval: Bool?
        let repTimesMs: [Int]?
        let repDistancesM: [Int]?
        let repRates: [Int]?

        enum CodingKeys: String, CodingKey {
            case id, label, position, rate
            case distanceM = "distance_m"
            case timeMs = "time_ms"
            case monitorPhotoPath = "monitor_photo_path"
            case screenPhotoPaths = "screen_photo_paths"
            case ocrConfidence = "ocr_confidence"
            case wasEdited = "was_edited"
            case repDistanceM = "rep_distance_m"
            case splits500Ms = "splits_500_ms"
            case isInterval = "is_interval"
            case repTimesMs = "rep_times_ms"
            case repDistancesM = "rep_distances_m"
            case repRates = "rep_rates"
        }
    }

    nonisolated private struct StoredPhoto: Decodable {
        let path: String
        let position: Int
    }

    private static let editColumns = """
        user_id, posted_by, caption, visibility, zone, rpe, workout_label, is_ranked, erg_event_id, photo_verified, \
        segments(id, label, position, distance_m, time_ms, rate, monitor_photo_path, screen_photo_paths, ocr_confidence, \
        was_edited, rep_distance_m, splits_500_ms, is_interval, rep_times_ms, rep_distances_m, rep_rates), \
        session_photos(path, position)
        """

    // MARK: - Loading

    /// Loads the post onto Review: its numbers, its photos (downloaded so they can be looked at,
    /// zoomed and read again), and every choice made when it was posted.
    @MainActor
    func loadPostToEdit() async {
        guard let sessionId = editingSessionId, !isLoadingPost else { return }
        isLoadingPost = true
        loadError = nil
        defer { isLoadingPost = false }
        do {
            let myId = try await SupabaseService.shared.auth.session.user.id
            let stored: StoredSession = try await SupabaseService.shared
                .from("sessions")
                .select(Self.editColumns)
                .eq("id", value: sessionId)
                .single()
                .execute()
                .value
            guard stored.userId == myId, stored.postedBy == nil || stored.postedBy == myId else {
                loadError = "You can only edit posts you made yourself."
                return
            }
            await loadClubTests()
            await loadOpenEvents()

            var pieces: [DraftSegment] = []
            for segment in stored.segments.sorted(by: { $0.position < $1.position }) {
                let paths = [segment.monitorPhotoPath].compactMap { $0 } + (segment.screenPhotoPaths ?? [])
                var photos: [DraftPhoto] = []
                for path in paths {
                    photos.append(DraftPhoto(jpeg: try await Self.download(path), storedPath: path))
                }
                pieces.append(DraftSegment(editing: Self.editablePiece(segment, photos: photos)))
            }
            var gallery: [GalleryPhoto] = []
            for photo in stored.photos.sorted(by: { $0.position < $1.position }) {
                gallery.append(GalleryPhoto(jpeg: try await Self.download(photo.path), storedPath: photo.path))
            }
            let tags = (try? await TagService.tags(of: [sessionId]))?[sessionId] ?? []

            segments = pieces
            galleryPhotos = gallery
            caption = stored.caption ?? ""
            visibility = stored.visibility
            rpe = stored.rpe.map { Int($0.rounded()) }
            taggedIds = tags.map(\.userId)
            // A test post's label is the test's name; anything else is training in its zone.
            sessionKind = availableKinds.first { $0.testLabel != nil && $0.testLabel == stored.workoutLabel } ?? .training
            if let zone = stored.zone.flatMap(TrainingZone.init(rawValue:)) { self.zone = zone }
            includeOnLeaderboards = stored.photoVerified ? (stored.isRanked ?? true) : true
            countsForEvent = stored.ergEventId != nil
            loadedErgEventId = stored.ergEventId
            loadedMainNumbers = mainSegment.map { [$0.distanceM, $0.timeMs] }
            // Its type was already decided when it was posted: no "this looks like a test" again.
            decidedTestKey = detectedTest?.key
            savedSnapshot = currentSnapshot
        } catch {
            loadError = "The post couldn't be loaded. \(error.localizedDescription)"
        }
    }

    private static func download(_ path: String) async throws -> Data {
        try await SupabaseService.shared.storage.from("monitors").download(path: path)
    }

    /// A stored piece as Review edits it: its reps become numbered rows again, so the rep table
    /// shows them and a photo joined on later stitches onto them.
    private static func editablePiece(_ stored: StoredSegment, photos: [DraftPhoto]) -> EditablePiece {
        let times = stored.repTimesMs ?? []
        let metres = stored.repDistancesM ?? []
        let rates = stored.repRates ?? []
        let repRows: [MonitorRow] = times.count == metres.count ? zip(times, metres).enumerated().map { index, rep in
            MonitorRow(timeMs: rep.0, distanceM: rep.1,
                       splitMs: rep.1 > 0 ? Int((Double(rep.0) / (Double(rep.1) / 500)).rounded()) : nil,
                       rate: index < rates.count ? rates[index] : nil, number: index + 1)
        } : []
        return EditablePiece(
            id: stored.id, label: stored.label, distanceM: stored.distanceM, timeMs: stored.timeMs,
            rate: stored.rate ?? 0, ocrConfidence: stored.ocrConfidence, wasEdited: stored.wasEdited,
            repDistanceM: stored.repDistanceM, isInterval: stored.isInterval ?? false, repRows: repRows,
            splitRows: [], splits500Ms: stored.splits500Ms, photos: photos
        )
    }

    // MARK: - Changes

    /// What's on screen now, to compare with `savedSnapshot`.
    var currentSnapshot: EditSnapshot {
        EditSnapshot(
            pieces: segments.map { segment in
                EditSnapshot.Piece(
                    id: segment.id, label: segment.label, distanceM: segment.distanceM, timeMs: segment.timeMs,
                    rate: segment.rate, isInterval: segment.isInterval,
                    reps: segment.isInterval ? segment.reps.map { [Double($0.distanceM), Double($0.timeMs), Double($0.rate)] } : [],
                    photos: segment.draftPhotos.map { $0.storedPath ?? $0.id.uuidString }
                )
            },
            gallery: galleryPhotos.map { $0.storedPath ?? $0.id.uuidString },
            caption: caption, visibility: visibility, zone: zone, kind: sessionKind.id, rpe: rpe,
            includeOnLeaderboards: includeOnLeaderboards, countsForEvent: countsForEvent, taggedIds: taggedIds
        )
    }

    /// Whether anything changed since the post was loaded: only then does leaving ask first.
    var hasUnsavedChanges: Bool {
        guard let savedSnapshot else { return false }
        return savedSnapshot != currentSnapshot
    }

    // MARK: - Saving

    private struct EditParams: Encodable {
        let p_session: UUID
        let p: EditPayload
    }

    private struct EditPayload: Encodable {
        let segments: [EditedSegment]
        let galleryPaths: [String]
        let results: [EditedResult]
        let caption: String
        let visibility: PostVisibility
        let zone: String
        let workoutLabel: String
        let rpe: Int?
        let ergEventId: UUID?
        let isRanked: Bool
        let avgRate: Double?

        enum CodingKeys: String, CodingKey {
            case segments, results, caption, visibility, zone, rpe
            case galleryPaths = "gallery_paths"
            case workoutLabel = "workout_label"
            case ergEventId = "erg_event_id"
            case isRanked = "is_ranked"
            case avgRate = "avg_rate"
        }
    }

    private struct EditedSegment: Encodable {
        let id: UUID
        let label: SegmentLabel
        let distanceM: Int
        let timeMs: Int
        let rate: Double
        let monitorPhotoPath: String?
        let screenPhotoPaths: [String]
        let ocrConfidence: Double?
        let wasEdited: Bool
        let isLead: Bool
        let repDistanceM: Int?
        let splits500Ms: [Int]?
        let isInterval: Bool
        let repTimesMs: [Int]?
        let repDistancesM: [Int]?
        let repRates: [Int]?

        enum CodingKeys: String, CodingKey {
            case id, label, rate
            case distanceM = "distance_m"
            case timeMs = "time_ms"
            case monitorPhotoPath = "monitor_photo_path"
            case screenPhotoPaths = "screen_photo_paths"
            case ocrConfidence = "ocr_confidence"
            case wasEdited = "was_edited"
            case isLead = "is_lead"
            case repDistanceM = "rep_distance_m"
            case splits500Ms = "splits_500_ms"
            case isInterval = "is_interval"
            case repTimesMs = "rep_times_ms"
            case repDistancesM = "rep_distances_m"
            case repRates = "rep_rates"
        }
    }

    private struct EditedResult: Encodable {
        let segmentId: UUID
        let distanceKey: String
        let distanceM: Int
        let timeMs: Int

        enum CodingKeys: String, CodingKey {
            case segmentId = "segment_id"
            case distanceKey = "distance_key"
            case distanceM = "distance_m"
            case timeMs = "time_ms"
        }
    }

    /// Saves the edited post: new photos are uploaded (photos already stored stay where they are),
    /// then the database saves everything at once and hands back the photos the post no longer
    /// uses, which are removed. True when it's saved.
    @MainActor
    func saveEditedPost() async -> Bool {
        guard let sessionId = editingSessionId, canPost else { return false }
        isPosting = true
        postError = nil
        defer { isPosting = false }

        if let problem = await moderationProblem() {
            postError = problem
            return false
        }

        do {
            let userId = try await SupabaseService.shared.auth.session.user.id
            func stored(_ photo: DraftPhoto) async throws -> String {
                if let path = photo.storedPath { return path }
                return try await StorageService.uploadEditedPhoto(photo.jpeg, userId: userId, sessionId: sessionId)
            }

            let leadID = leadSegmentID
            var edited: [EditedSegment] = []
            for segment in segments {
                var paths: [String] = []
                for photo in segment.draftPhotos { paths.append(try await stored(photo)) }
                let reps = segment.isInterval ? segment.postedReps : []
                edited.append(EditedSegment(
                    id: segment.id, label: segment.label, distanceM: segment.distanceM, timeMs: segment.timeMs,
                    rate: segment.rate, monitorPhotoPath: paths.first, screenPhotoPaths: Array(paths.dropFirst()),
                    ocrConfidence: segment.isManual ? nil : segment.ocrConfidence,
                    wasEdited: segment.numbersEdited, isLead: segment.id == leadID,
                    repDistanceM: segment.repDistanceM, splits500Ms: segment.postedSplitRowsMs,
                    isInterval: segment.isInterval,
                    repTimesMs: reps.isEmpty ? nil : reps.map(\.timeMs),
                    repDistancesM: reps.isEmpty ? nil : reps.map(\.distanceM),
                    repRates: reps.isEmpty ? nil : segment.postedRepRates
                ))
            }
            var galleryPaths: [String] = []
            for photo in galleryPhotos {
                if let path = photo.storedPath {
                    galleryPaths.append(path)
                } else {
                    galleryPaths.append(try await StorageService.uploadEditedPhoto(photo.jpeg, userId: userId, sessionId: sessionId))
                }
            }

            let isRanked = !isManual && includeOnLeaderboards
            let results = isRanked ? autoRankedResults.map {
                EditedResult(segmentId: $0.segmentId, distanceKey: $0.key, distanceM: $0.distanceM, timeMs: $0.timeMs)
            } : []
            // A closed event stays only while the main piece's numbers are the ones it counted.
            let mainUnchanged = loadedMainNumbers == mainSegment.map { [$0.distanceM, $0.timeMs] }
            let eventId = countsForEvent ? (matchingEvent?.id ?? (mainUnchanged ? loadedErgEventId : nil)) : nil

            let payload = EditPayload(
                segments: edited, galleryPaths: galleryPaths, results: results, caption: caption,
                visibility: visibility, zone: zone.rawValue, workoutLabel: sessionKind.testLabel ?? zone.rawValue,
                rpe: rpe, ergEventId: eventId, isRanked: isRanked, avgRate: avgRate
            )
            let unused: [String] = try await SupabaseService.shared
                .rpc("edit_session", params: EditParams(p_session: sessionId, p: payload))
                .execute()
                .value

            // Saved. Photos it no longer uses go, best-effort: one left behind is never shown.
            let own = unused.filter { $0.hasPrefix("\(userId.uuidString.lowercased())/") }
            if !own.isEmpty {
                _ = try? await SupabaseService.shared.storage.from("monitors").remove(paths: own)
            }
            if taggedIds != savedSnapshot?.taggedIds {
                do {
                    try await TagService.set(taggedIds, on: sessionId)
                } catch {
                    print("Tagging the edited post failed (\(sessionId)): \(error)")
                }
            }
            savedSnapshot = currentSnapshot
            NotificationCenter.default.post(name: .sessionCorrected, object: sessionId)
            return true
        } catch {
            postError = error.localizedDescription
            return false
        }
    }
}
