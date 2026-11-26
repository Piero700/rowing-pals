//
//  ReviewSheetViewModel+TurnsPost.swift
//  Rowing Pals
//

import Foundation
import Supabase

/// Posting a workout rowed in turns (decision 112): one upload makes a post for every rower who
/// rowed a piece. The photos go up once, into the poster's folder under the group id (which is
/// also the poster's own session id), and `post_turns_session` writes everyone's rows together.
extension ReviewSheetViewModel {
    /// Where each segment's photos go: the first as `<poster>/<group>/<position>.jpg`, the next
    /// screens as `<poster>/<group>/<position>-<screen>.jpg`, as `post()` names them. Segments
    /// without photos, or that gave no piece, are left out.
    func plannedTurnsPhotoPaths(posterId: UUID, groupId: UUID) -> [DraftSegment.ID: [String]] {
        var paths: [DraftSegment.ID: [String]] = [:]
        let withPieces = turnsPhotoSegmentIds
        for (position, segment) in segments.enumerated() where !segment.photos.isEmpty && withPieces.contains(segment.id) {
            paths[segment.id] = segment.photos.indices.map { screen in
                screen == 0
                    ? StorageService.segmentPhotoPath(userId: posterId, sessionId: groupId, position: position)
                    : StorageService.segmentScreenPath(userId: posterId, sessionId: groupId, position: position, screen: screen)
            }
        }
        return paths
    }

    /// What `post_turns_session` writes: for every rower with at least one piece, in turn order, one
    /// Main segment holding their pieces, and the test results those pieces set. `photoPaths` are
    /// the uploaded paths of each segment's photos, in photo order.
    func turnsPayload(posterId: UUID, groupId: UUID, photoPaths: [DraftSegment.ID: [String]]) -> TurnsPostPayload {
        let pieces = turnPieces
        let byRower = TurnRules.byRower(pieces, owners: turnOwners)
        let isRanked = !isManual && includeOnLeaderboards
        let clubmateIds = Set(clubmates.map(\.id))
        let photographed = Set(segments.filter { !$0.isManual }.map(\.id))

        let rowers: [TurnsPostPayload.Rower] = turnRowers.compactMap { rower in
            guard let mine = byRower[rower], !mine.isEmpty else { return nil }
            let isPoster = rower == posterId
            let segment = Self.turnsSegment(for: mine, photoPaths: photoPaths)

            var results: [TurnsPostPayload.Result] = []
            if isRanked {
                // The poster's club tests count only for rowers in the poster's club.
                let tests = StandardTest.all
                    + (isPoster || clubmateIds.contains(rower) ? clubTests.map(\.asTest) : [])
                // Only pieces read off a photo can rank, as in `post()`.
                let rankable = mine.filter { photographed.contains($0.segmentId) }
                let piece = AutoRanking.Piece(
                    segmentId: segment.id, label: .main,
                    distanceM: segment.isInterval ? 0 : (rankable.isEmpty ? 0 : segment.distanceM),
                    timeMs: segment.isInterval ? 0 : (rankable.isEmpty ? 0 : segment.timeMs),
                    isInterval: segment.isInterval,
                    reps: rankable.map { ($0.distanceM, $0.timeMs) })
                results = AutoRanking.results(for: [piece], tests: tests).compactMap { result in
                    guard let test = tests.first(where: { $0.key == result.key }) else { return nil }
                    return TurnsPostPayload.Result(
                        segmentId: result.segmentId, distanceKey: result.key, distanceM: result.distanceM,
                        timeMs: result.timeMs, splitMs: result.splitMs, isDurationBased: test.isDurationBased)
                }
            }

            return TurnsPostPayload.Rower(
                userId: rower,
                isPoster: isPoster,
                caption: isPoster && !caption.isEmpty ? caption : nil,
                rpe: isPoster ? rpe : nil,
                workoutId: isPoster ? linkedWorkout?.id : nil,
                ergEventId: isPoster && countsForEvent ? matchingEvent?.id : nil,
                workoutLabel: isPoster ? (sessionKind.testLabel ?? zone.rawValue) : nil,
                visibility: isPoster ? visibility : .everyone,
                segment: segment,
                results: results)
        }

        return TurnsPostPayload(
            group: groupId,
            photoVerified: !isManual,
            isRanked: isRanked,
            zone: zone.rawValue,
            sessionDate: Self.localDay(Date()),
            rowers: rowers)
    }

    /// One rower's segment. It is an interval workout when any of their pieces was a rep, or when
    /// they rowed more than one piece, so each piece keeps its own numbers. The monitor photo is
    /// the first photo of the segment their first piece came from; the next screens are every
    /// other photo of the segments their pieces came from.
    static func turnsSegment(for pieces: [TurnPiece], photoPaths: [DraftSegment.ID: [String]]) -> TurnsPostPayload.Segment {
        let distance = pieces.reduce(0) { $0 + $1.distanceM }
        let time = pieces.reduce(0) { $0 + $1.timeMs }
        let split = distance > 0 ? Int((Double(time) * 500 / Double(distance)).rounded()) : 0
        let readRates = pieces.compactMap(\.rate)
        let rate = readRates.isEmpty
            ? 0
            : ((Double(readRates.reduce(0, +)) / Double(readRates.count)) * 10).rounded() / 10
        let isInterval = pieces.count > 1 || pieces.contains { $0.repIndex != nil }

        var sourceSegments: [DraftSegment.ID] = []
        for piece in pieces where !sourceSegments.contains(piece.segmentId) { sourceSegments.append(piece.segmentId) }
        // The first photo found across their segments, so a photo-less first segment doesn't leave
        // the monitor empty while next screens are set.
        let monitor = sourceSegments.lazy.compactMap { photoPaths[$0]?.first }.first
        var screens: [String] = []
        for id in sourceSegments {
            for path in photoPaths[id] ?? [] where path != monitor && !screens.contains(path) { screens.append(path) }
        }

        return TurnsPostPayload.Segment(
            id: UUID(),
            label: .main,
            distanceM: distance,
            timeMs: time,
            splitMs: split,
            rate: rate,
            isInterval: isInterval,
            repTimesMs: isInterval ? pieces.map(\.timeMs) : nil,
            repDistancesM: isInterval ? pieces.map(\.distanceM) : nil,
            repRates: isInterval ? pieces.map { $0.rate ?? 0 } : nil,
            monitorPhotoPath: monitor,
            screenPhotoPaths: screens.isEmpty ? nil : screens)
    }

    /// Posts for every rower: the same caption and photo checks as `post()`, the photos uploaded
    /// once into the poster's folder under a new group id, then one `post_turns_session` call.
    /// The poster's gallery photos are attached to their own post afterwards.
    @MainActor
    func postInTurns() async -> Bool {
        isPosting = true
        postError = nil
        defer { isPosting = false }

        if let problem = await moderationProblem() {
            postError = problem
            return false
        }

        do {
            let userId = try await SupabaseService.shared.auth.session.user.id
            guard turnRowers.contains(userId) else {
                postError = "Couldn't post for everyone. Close this and try again."
                return false
            }
            // The poster's own session id: their selfie and gallery photos are named after it, as
            // in `post()`, and every monitor photo sits under it.
            let groupId = UUID()

            if let selfieJPEG {
                try await StorageService.uploadSessionPhoto(selfieJPEG, bucket: "selfies", userId: userId, sessionId: groupId)
            }
            // Only the photos of segments that gave a piece: nobody's post would show the rest.
            let withPieces = turnsPhotoSegmentIds
            for (position, segment) in segments.enumerated() where withPieces.contains(segment.id) {
                for (screen, jpeg) in segment.photos.enumerated() {
                    if screen == 0 {
                        _ = try await StorageService.uploadSegmentPhoto(jpeg, userId: userId, sessionId: groupId, position: position)
                    } else {
                        _ = try await StorageService.uploadSegmentScreen(
                            jpeg, userId: userId, sessionId: groupId, position: position, screen: screen)
                    }
                }
            }
            var galleryPaths: [String] = []
            for (index, photo) in galleryPhotos.enumerated() {
                galleryPaths.append(try await StorageService.uploadGalleryPhoto(
                    photo.jpeg, userId: userId, sessionId: groupId, index: index))
            }

            let payload = turnsPayload(
                posterId: userId, groupId: groupId,
                photoPaths: plannedTurnsPhotoPaths(posterId: userId, groupId: groupId))
            _ = try await TurnsPostService.post(payload)

            // The posts are saved; a failure here only leaves the gallery photos off the poster's.
            if !galleryPaths.isEmpty {
                struct GalleryRow: Encodable {
                    let session_id: UUID
                    let position: Int
                    let path: String
                }
                let rows = galleryPaths.enumerated().map { GalleryRow(session_id: groupId, position: $0.offset, path: $0.element) }
                do {
                    try await SupabaseService.shared.from("session_photos").insert(rows).execute()
                } catch {
                    print("Adding gallery photos to the turns post failed (\(groupId)): \(error)")
                }
            }
            return true
        } catch {
            postError = error.localizedDescription
            return false
        }
    }
}
