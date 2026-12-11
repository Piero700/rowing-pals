//
//  EditPostTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Edit post (decision 119): a posted piece loads back unchanged, a correction marks it EDITED,
/// and leaving asks only when something changed.
@MainActor
struct EditPostTests {
    /// A posted 10 × 500m: every rep 1:45.0 at 28, 17:30.0 in all.
    private static func postedIntervals(wasEdited: Bool = false) -> EditablePiece {
        let rows = (1...10).map { MonitorRow(timeMs: 105_000, distanceM: 500, splitMs: 105_000, rate: 28, number: $0) }
        return EditablePiece(
            id: UUID(), label: .main, distanceM: 5000, timeMs: 1_050_000, rate: 28, ocrConfidence: 0.9,
            wasEdited: wasEdited, repDistanceM: 500, isInterval: true, repRows: rows, splitRows: [],
            splits500Ms: nil, photos: [DraftPhoto(jpeg: Data([1]), storedPath: "me/post/0.jpg"),
                                       DraftPhoto(jpeg: Data([2]), storedPath: "me/post/0-1.jpg")]
        )
    }

    @Test func aPostedPieceLoadsBackWithEveryRepAndNoEdit() {
        let piece = DraftSegment(editing: Self.postedIntervals())
        #expect(piece.repsAreComplete)
        #expect(piece.postedReps.count == 10)
        #expect(!piece.numbersEdited)
        #expect(piece.photos.count == 2)
    }

    @Test func correctingARepMarksThePostEdited() {
        var piece = DraftSegment(editing: Self.postedIntervals())
        piece.setRep(3, to: DraftRep(distanceM: 500, timeMs: 104_000, rate: 29))
        #expect(piece.numbersEdited)
        #expect(piece.timeMs == 1_049_000)
        #expect(piece.repsAreComplete)
    }

    @Test func anEditedPostStaysEditedWhenSavedAgain() {
        let piece = DraftSegment(editing: Self.postedIntervals(wasEdited: true))
        #expect(piece.numbersEdited)
    }

    @Test func leavingAsksOnlyWhenSomethingChanged() {
        let model = ReviewSheetViewModel(editingSessionId: UUID())
        model.segments = [DraftSegment(editing: Self.postedIntervals())]
        model.caption = "Morning row"
        model.savedSnapshot = model.currentSnapshot
        #expect(!model.hasUnsavedChanges)

        model.caption = "Morning row!"
        #expect(model.hasUnsavedChanges)
        model.caption = "Morning row"
        #expect(!model.hasUnsavedChanges)

        model.segments[0].setRep(0, to: DraftRep(distanceM: 500, timeMs: 106_000, rate: 28))
        #expect(model.hasUnsavedChanges)
    }

    @Test func removingAPhotoIsAChange() {
        let model = ReviewSheetViewModel(editingSessionId: UUID())
        model.segments = [DraftSegment(editing: Self.postedIntervals())]
        model.savedSnapshot = model.currentSnapshot
        model.galleryPhotos.append(.init(jpeg: Data([3])))
        #expect(model.hasUnsavedChanges)
    }

    @Test func editingNeverOffersRowingInTurns() {
        let model = ReviewSheetViewModel(editingSessionId: UUID())
        model.segments = [DraftSegment(editing: Self.postedIntervals()), DraftSegment(editing: Self.postedIntervals())]
        #expect(!model.showsTurns)
    }
}
