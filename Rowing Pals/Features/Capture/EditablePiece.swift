//
//  EditablePiece.swift
//  Rowing Pals
//

import Foundation

/// A posted piece as Edit post loads it, before it becomes a `DraftSegment`: its numbers, its reps
/// or splits as rows, and its stored photos downloaded.
struct EditablePiece {
    let id: UUID
    let label: SegmentLabel
    let distanceM: Int
    let timeMs: Int
    let rate: Double
    let ocrConfidence: Double?
    let wasEdited: Bool
    let repDistanceM: Int?
    let isInterval: Bool
    let repRows: [MonitorRow]
    let splitRows: [MonitorRow]
    /// A continuous piece's 500m splits as posted.
    let splits500Ms: [Int]?
    let photos: [DraftPhoto]
}
