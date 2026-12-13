//
//  EditSnapshot.swift
//  Rowing Pals
//

import Foundation

/// Everything Edit post can change, in a form that compares: what the post was when it was
/// loaded, against what's on screen now. Different means there are changes to save, and leaving
/// asks first (decision 119, user 2026-12-11: "it will not appear if no changes are made").
struct EditSnapshot: Equatable {
    struct Piece: Equatable {
        let id: UUID
        let label: SegmentLabel
        let distanceM: Int
        let timeMs: Int
        let rate: Double
        let isInterval: Bool
        let reps: [[Double]]
        /// Each photo's stored path, or its own id while it's new.
        let photos: [String]
    }

    let pieces: [Piece]
    let gallery: [String]
    let caption: String
    let visibility: PostVisibility
    let zone: TrainingZone
    let kind: String
    let rpe: Int?
    let includeOnLeaderboards: Bool
    let countsForEvent: Bool
    let taggedIds: [UUID]
}
