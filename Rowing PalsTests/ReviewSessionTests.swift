//
//  ReviewSessionTests.swift
//  Rowing PalsTests
//

import Foundation
import SwiftUI
import Testing
@testable import Rowing_Pals

/// Redesign phase F: session-type validation, the derived average, the
/// always-required stroke-rate confirmation, and what a manual entry is
/// allowed to do (docs/design/v2-decisions.md; manual sessions stay personal).
struct ReviewSessionTests {
    private static let twoK = StandardTest.all.first { $0.key == "2k" }!
    private static let thirtyMin = StandardTest.all.first { $0.key == "30min" }!

    /// A photographed piece with every field read at full confidence.
    private static func photographedSegment(
        distanceM: Int, timeMs: Int, rate: Double, label: SegmentLabel = .main
    ) -> DraftSegment {
        let fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: timeMs, confidence: 1),
            distanceM: MonitorField(value: distanceM, confidence: 1),
            splitMs: MonitorField(value: 999_999, confidence: 1),
            rate: MonitorField(value: rate, confidence: 1)
        )
        return DraftSegment(label: label, photoJPEG: Data([0]), fields: fields)
    }

    // MARK: StandardTest.accepts

    @Test func distanceTestNeedsExactDistance() {
        #expect(Self.twoK.accepts(distanceM: 2000, timeMs: 420_000))
        #expect(!Self.twoK.accepts(distanceM: 1999, timeMs: 420_000))
        #expect(!Self.twoK.accepts(distanceM: 2001, timeMs: 420_000))
    }

    @Test func timedTestAllowsSmallFinishTolerance() {
        let thirty = 30 * 60 * 1000
        #expect(Self.thirtyMin.accepts(distanceM: 8000, timeMs: thirty))
        #expect(Self.thirtyMin.accepts(distanceM: 8000, timeMs: thirty + 1500))
        #expect(!Self.thirtyMin.accepts(distanceM: 8000, timeMs: thirty + 60_000))
    }

    // MARK: SessionKind

    @Test func trainingHasNoProblem() {
        #expect(SessionKind.training.problem(distanceM: 1234, timeMs: 5678) == nil)
    }

    @Test func testKindExplainsAMismatch() {
        let kind = SessionKind.test(Self.twoK)
        #expect(kind.problem(distanceM: 2000, timeMs: 420_000) == nil)
        #expect(kind.problem(distanceM: 1800, timeMs: 420_000) != nil)
    }

    @Test func dropdownOffersTrainingThenEveryStandardTest() {
        let kinds = SessionKind.allCases
        #expect(kinds.first == .training)
        #expect(kinds.count == StandardTest.all.count + 1)
    }

    @Test func testKindStoresItsOwnLabel() {
        #expect(SessionKind.test(Self.twoK).testLabel == "2k test")
        #expect(SessionKind.training.testLabel == nil)
    }

    // MARK: Derived average

    @Test func averageIsDerivedFromDistanceAndTimeNotTheMonitor() {
        // 2000 m in 7:00.0 → 105 s per 500 m, whatever split the monitor showed.
        let segment = Self.photographedSegment(distanceM: 2000, timeMs: 420_000, rate: 24)
        #expect(segment.splitMs == 105_000)
    }

    @Test func averageUpdatesWhenDistanceOrTimeChange() {
        var segment = Self.photographedSegment(distanceM: 2000, timeMs: 420_000, rate: 24)
        segment.timeMs = 400_000
        segment.recomputeSplit()
        #expect(segment.splitMs == 100_000)
    }

    @Test func averageIsZeroUntilBothAreKnown() {
        var segment = DraftSegment(manualLabel: .main)
        segment.distanceM = 2000
        segment.recomputeSplit()
        #expect(segment.splitMs == 0)
    }

    // MARK: Stroke rate

    @Test func photographedPieceNeedsNoRateConfirmation() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.segments = [Self.photographedSegment(distanceM: 2000, timeMs: 420_000, rate: 24)]
        #expect(vm.postBlocker == nil)
        #expect(vm.canPost)
    }

    // MARK: Session type on a photographed session

    @Test func choosingATestBlocksPostingWhenTheDistanceDoesNotMatch() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.segments = [Self.photographedSegment(distanceM: 1800, timeMs: 420_000, rate: 24)]
        vm.sessionKind = .test(Self.twoK)
        #expect(vm.sessionKindProblem != nil)
        #expect(!vm.canPost)

        vm.sessionKind = .training
        #expect(vm.canPost)
    }

    @Test func aTestNeedsAMainPiece() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.segments = [Self.photographedSegment(distanceM: 2000, timeMs: 420_000, rate: 24, label: .extra)]
        vm.sessionKind = .test(Self.twoK)
        #expect(vm.sessionKindProblem != nil)
    }

    @Test func aMatchingMainPieceOnlySuggestsATest() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.segments = [Self.photographedSegment(distanceM: 2000, timeMs: 420_000, rate: 24)]
        #expect(vm.detectedTest?.key == "2k")
        #expect(vm.showsTestPrompt)
        // Nothing enters the rankings until the rower says yes.
        #expect(vm.sessionKind == .training)

        vm.decideTest(accepted: true)
        #expect(vm.sessionKind == .test(Self.twoK))
        #expect(!vm.showsTestPrompt)
    }

    @Test func decliningTheSuggestionHidesItAndStaysTraining() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.segments = [Self.photographedSegment(distanceM: 2000, timeMs: 420_000, rate: 24)]
        vm.decideTest(accepted: false)
        #expect(vm.sessionKind == .training)
        #expect(!vm.showsTestPrompt)
    }

    // MARK: Manual entry

    @Test func manualEntryStartsWithOneBlankPiece() {
        let vm = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false)
        #expect(vm.isManual)
        #expect(vm.segments.count == 1)
        #expect(vm.segments[0].isManual)
    }

    @Test func manualEntryCannotBePostedBlank() {
        let vm = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false)
        #expect(vm.postBlocker == "Enter a distance and time for every piece.")
        #expect(!vm.canPost)
    }

    @Test func manualEntryNeedsAStrokeRate() {
        let vm = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false)
        vm.segments[0].distanceM = 5000
        vm.segments[0].timeMs = 1_200_000
        #expect(vm.postBlocker == "Enter the stroke rate for every piece.")
        vm.segments[0].rate = 20
        #expect(vm.canPost)
    }

    @Test func manualEntryIsTrainingOnlyAndNeverSuggestsATest() {
        let vm = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false)
        vm.segments[0].distanceM = 2000
        vm.segments[0].timeMs = 420_000
        vm.segments[0].rate = 24
        #expect(vm.availableKinds == [.training])
        #expect(vm.detectedTest == nil)
        #expect(!vm.showsTestPrompt)
    }

    @Test func removingAPieceLeavesTheOthers() {
        let vm = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false)
        vm.addManualSegment()
        #expect(vm.segments.count == 2)
        vm.removeSegment(vm.segments[1].id)
        #expect(vm.segments.count == 1)
    }

    // MARK: Extra photos

    @Test func extraPhotosCanBeAddedAndRemoved() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.addGalleryPhoto(Data([1]))
        vm.addGalleryPhoto(Data([2]))
        #expect(vm.galleryPhotos.count == 2)
        vm.removeGalleryPhoto(vm.galleryPhotos[0].id)
        #expect(vm.galleryPhotos.map(\.jpeg) == [Data([2])])
    }

    // MARK: Several photos at once

    @MainActor
    @Test func testInitialPhotosBecomePiecesInOrder() async {
        let first = Data([1]), second = Data([2])
        let stubs: [Data: ParsedMonitorFields] = [
            first: ParsedMonitorFields(
                elapsedTimeMs: MonitorField(value: 420_000, confidence: 1),
                distanceM: MonitorField(value: 2000, confidence: 1),
                splitMs: MonitorField(value: 105_000, confidence: 1),
                rate: MonitorField(value: 24, confidence: 1)),
            second: ParsedMonitorFields(
                elapsedTimeMs: MonitorField(value: 210_000, confidence: 1),
                distanceM: MonitorField(value: 1000, confidence: 1),
                splitMs: MonitorField(value: 105_000, confidence: 1),
                rate: MonitorField(value: 24, confidence: 1)),
        ]
        let model = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false, startsBlank: false)
        model.fieldReader = { stubs[$0]! }
        await model.addInitialPhotos([first, second])
        #expect(model.segments.map(\.distanceM) == [2000, 1000])
        #expect(model.segments.map(\.label) == [.main, .extra])
    }

    // MARK: Joining screens keeps every photo

    private static func screen(total: (Int, Int), interval: Bool, rows: [MonitorRow]) -> ParsedMonitorFields {
        var fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: total.1, confidence: 1),
            distanceM: MonitorField(value: total.0, confidence: 1),
            splitMs: MonitorField(value: 100_000, confidence: 1),
            rate: MonitorField(value: 24, confidence: 1),
            repDistanceM: interval ? 500 : nil,
            isIntervalWorkout: interval)
        if interval { fields.repRows = rows } else { fields.splitRows = rows }
        return fields
    }

    private static func row(_ number: Int, rate: Int = 24) -> MonitorRow {
        MonitorRow(timeMs: 100_000 + number, distanceM: 500, splitMs: 100_000 + number, rate: rate, number: number)
    }

    @MainActor
    private static func model(_ stubs: [Data: ParsedMonitorFields]) -> ReviewSheetViewModel {
        let model = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: true, startsBlank: false)
        model.fieldReader = { stubs[$0]! }
        return model
    }

    @MainActor
    @Test func testNextScreenOfIntervalKeepsItsPhoto() async {
        let a = Data([1]), b = Data([2])
        let model = Self.model([
            a: Self.screen(total: (4000, 800_000), interval: true, rows: (1...4).map { Self.row($0) }),
            b: Self.screen(total: (4000, 800_000), interval: true, rows: (4...8).map { Self.row($0) }),
        ])
        await model.addInitialPhotos([a, b])
        #expect(model.segments.count == 1)
        #expect(model.segments[0].postedReps.count == 8)
        #expect(model.segments[0].photos == [a, b])
    }

    @MainActor
    @Test func testNextScreenOfContinuousPieceJoinsSplitRows() async {
        let a = Data([1]), b = Data([2])
        let model = Self.model([
            a: Self.screen(total: (5000, 1_000_000), interval: false, rows: (1...6).map { Self.row($0) }),
            b: Self.screen(total: (5000, 1_000_000), interval: false, rows: (6...10).map { Self.row($0) }),
        ])
        await model.addInitialPhotos([a, b])
        #expect(model.segments.count == 1)
        #expect(model.segments[0].splitRowsMs?.count == 10)
        #expect(model.segments[0].photos.count == 2)
    }

    @MainActor
    @Test func testScreensPickedInReverseOrderStillJoinInOrder() async {
        let a = Data([1]), b = Data([2])
        let model = Self.model([
            a: Self.screen(total: (4000, 800_000), interval: true, rows: (5...8).map { Self.row($0) }),
            b: Self.screen(total: (4000, 800_000), interval: true, rows: (1...4).map { Self.row($0) }),
        ])
        await model.addInitialPhotos([a, b])
        #expect(model.segments.count == 1)
        #expect(model.segments[0].repRows.compactMap(\.number) == Array(1...8))
    }

    @MainActor
    @Test func testSameScreenTwiceAddsNoReps() async {
        let a = Data([1]), b = Data([2])
        let fields = Self.screen(total: (2000, 400_000), interval: true, rows: (1...4).map { Self.row($0) })
        let model = Self.model([a: fields, b: fields])
        await model.addInitialPhotos([a, b])
        #expect(model.segments.count == 1)
        #expect(model.segments[0].postedReps.count == 4)
        #expect(model.segments[0].photos.count == 2)
    }

    @MainActor
    @Test func testJoinWithPreviousMovesPhotosAndRows() async {
        let a = Data([1]), b = Data([2])
        let model = Self.model([
            a: Self.screen(total: (4000, 800_000), interval: true, rows: (1...4).map { Self.row($0, rate: 30) }),
            b: Self.screen(total: (4000, 900_000), interval: true, rows: (5...8).map { Self.row($0, rate: 0) }),
        ])
        await model.addInitialPhotos([a, b])
        #expect(model.segments.count == 2)
        model.joinWithPrevious(model.segments[1].id)
        #expect(model.segments.count == 1)
        #expect(model.segments[0].photos == [a, b])
        #expect(model.segments[0].postedReps.count == 8)
        #expect(model.segments[0].postedRepRates == [30, 30, 30, 30, 0, 0, 0, 0])
    }

    @MainActor
    @Test func testJoinAndNotMonitorAreOnlyOfferedWhenTheyCanWork() async {
        let a = Data([1]), b = Data([2])
        let model = Self.model([
            a: Self.screen(total: (4000, 800_000), interval: true, rows: (1...4).map { Self.row($0, rate: 30) }),
            b: Self.screen(total: (2000, 400_000), interval: false, rows: []),
        ])
        await model.addInitialPhotos([a, b])
        #expect(model.segments.count == 2)
        #expect(!model.canJoinWithPrevious(model.segments[0]))
        #expect(model.canJoinWithPrevious(model.segments[1]))
        #expect(model.canMoveToGallery(model.segments[1]))
        model.galleryPhotos = (0..<ReviewSheetViewModel.maxGalleryPhotos).map { _ in
            ReviewSheetViewModel.GalleryPhoto(jpeg: Data([9]), fields: nil)
        }
        #expect(!model.canMoveToGallery(model.segments[1]))
    }

    @MainActor
    @Test func testNotAMonitorMovesEveryPhotoOfThePiece() async {
        let a = Data([1]), b = Data([2])
        let fields = Self.screen(total: (2000, 400_000), interval: true, rows: (1...4).map { Self.row($0) })
        let model = Self.model([a: fields, b: fields])
        await model.addInitialPhotos([a, b])
        model.moveSegmentToGallery(model.segments[0].id)
        #expect(model.segments.isEmpty)
        #expect(model.galleryPhotos.map(\.jpeg) == [a, b])
    }

    @MainActor
    @Test func testNotAMonitorDoesNothingWhenGalleryIsFull() async {
        let a = Data([1]), b = Data([2])
        let fields = Self.screen(total: (2000, 400_000), interval: true, rows: (1...4).map { Self.row($0) })
        let model = Self.model([a: fields, b: fields])
        await model.addInitialPhotos([a, b])
        for i in 0..<(ReviewSheetViewModel.maxGalleryPhotos - 1) { model.addGalleryPhoto(Data([UInt8(10 + i)])) }
        model.moveSegmentToGallery(model.segments[0].id)
        #expect(model.segments.count == 1)
        #expect(model.segments[0].photos == [a, b])
        #expect(model.galleryPhotos.count == ReviewSheetViewModel.maxGalleryPhotos - 1)
    }

    // MARK: Rowed in turns

    /// A photographed interval segment (turns only show for pieces read off a photo).
    private static func intervalSegment(reps: Int, label: SegmentLabel = .main) -> DraftSegment {
        var segment = DraftSegment(manualLabel: label)
        segment.photos = [Data([0])]
        segment.isInterval = true
        segment.distanceM = 500 * reps
        segment.timeMs = 100_000 * reps
        segment.rate = 24
        segment.repRows = (1...reps).map {
            MonitorRow(timeMs: 100_000 + $0, distanceM: 500, splitMs: 100_000, rate: 24, number: $0)
        }
        return segment
    }

    @MainActor
    private static func turnsModel(pieces: Int, poster: UUID) -> ReviewSheetViewModel {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.segments = [intervalSegment(reps: pieces)]
        vm.posterId = poster
        return vm
    }

    @MainActor
    @Test func testTurnsStartWithPosterFirst() {
        let me = UUID()
        let vm = Self.turnsModel(pieces: 6, poster: me)
        vm.rowsInTurns = true
        #expect(vm.turnRowers == [me])
        #expect(vm.turnsProblem != nil)
        #expect(vm.postBlocker == vm.turnsProblem)
    }

    @MainActor
    @Test func testMovedPieceSurvivesReorder() {
        let me = UUID(), a = UUID(), c = UUID()
        let vm = Self.turnsModel(pieces: 6, poster: me)
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a, c])
        #expect(vm.turnsProblem == nil)
        vm.moveTurnPiece(2, to: a)
        vm.setTurnRowers([a, me, c])
        #expect(vm.turnOwners == [a, me, a, a, me, c])
        #expect(vm.taggedIds == [a, c])
    }

    @MainActor
    @Test func testStaleOverridesAreDropped() {
        let me = UUID(), a = UUID()
        let vm = Self.turnsModel(pieces: 6, poster: me)
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        vm.moveTurnPiece(5, to: a)
        vm.moveTurnPiece(1, to: me)
        // Piece 5 disappears; a override for a removed rower returns to rotation.
        vm.segments = [Self.intervalSegment(reps: 4)]
        #expect(vm.turnOwners.count == 4)
        #expect(vm.turnOverrides.keys.allSatisfy { ($0.repIndex ?? 0) < 4 })
        vm.setTurnRowers([me])
        #expect(vm.turnOwners == [me, me, me, me])
        #expect(vm.turnOverrides.values.allSatisfy { $0 == me })
    }

    @MainActor
    @Test func testTurnsHiddenForOnePiece() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        var segment = DraftSegment(manualLabel: .main)
        segment.distanceM = 2000
        segment.timeMs = 420_000
        segment.rate = 24
        vm.segments = [segment]
        #expect(vm.showsTurns == false)
        vm.segments = [Self.intervalSegment(reps: 4)]
        #expect(vm.showsTurns == true)
    }

    @MainActor
    @Test func testTurnsDoNotBlockWhenSectionHidden() {
        let me = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        vm.rowsInTurns = true
        vm.segments = [Self.intervalSegment(reps: 1)]
        #expect(vm.showsTurns == false)
        #expect(vm.postBlocker == nil)
    }

    /// Rowing in turns tags everyone else who rowed, and Review names them straight away, friends
    /// outside the club too (user, 2026-12-11: "I can't see who I tagged").
    @MainActor
    @Test func turnRowersAreTaggedAndNamedOnReview() {
        let me = UUID(), friend = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        vm.turnPartners = [TurnPartner(id: friend, displayName: "Ana")]
        vm.rowsInTurns = true
        vm.setTurnRowers([me, friend])
        #expect(vm.taggedIds == [friend])
        #expect(vm.taggedNames == ["Ana"])
    }

    /// Unticking a turn rower in the tag picker doesn't untag them: they're getting the post.
    @MainActor
    @Test func turnRowersStayTaggedWhenThePickerUnticksThem() {
        let me = UUID(), friend = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        vm.turnPartners = [TurnPartner(id: friend, displayName: "Ana")]
        vm.rowsInTurns = true
        vm.setTurnRowers([me, friend])
        vm.setTagged([])
        #expect(vm.taggedIds == [friend])
    }

    /// Moving a rower who was added second changes the order (it used to revert on the phone).
    @MainActor
    @Test func reorderingAnAddedRowerKeepsTheNewOrder() {
        let me = UUID(), a = UUID(), b = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        vm.setTurnRowers(vm.turnRowers + [b])
        var order = vm.turnRowers
        order.move(fromOffsets: IndexSet(integer: 2), toOffset: 0)
        vm.setTurnRowers(order)
        #expect(vm.turnRowers == [b, me, a])
        vm.setTurnRowers(vm.turnRowers.filter { $0 != a })
        #expect(vm.turnRowers == [b, me])
    }

    @MainActor
    @Test func testFailedPartnerLoadIsRetried() async {
        struct Down: Error {}
        let me = UUID(), a = UUID()
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        var calls = 0
        vm.posterLoader = { me }
        vm.partnerLoader = {
            calls += 1
            if calls == 1 { throw Down() }
            return [TurnPartner(id: a, displayName: "Ana")]
        }
        await vm.loadTurnPartners()
        #expect(vm.hasLoadedTurnPartners == false)
        #expect(vm.turnPartners.isEmpty)
        #expect(vm.posterId == me)
        await vm.loadTurnPartners()
        #expect(vm.hasLoadedTurnPartners == true)
        #expect(vm.turnPartners.map(\.id) == [a])
        await vm.loadTurnPartners()
        #expect(calls == 2)
    }

    @MainActor
    @Test func testPosterLookupIsRetriedUntilItWorks() async {
        struct Down: Error {}
        let me = UUID()
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        var calls = 0
        vm.posterLoader = { calls += 1; if calls == 1 { throw Down() }; return me }
        vm.partnerLoader = { [] }
        await vm.loadTurnPartners()
        #expect(vm.posterId == nil)
        #expect(vm.hasLoadedTurnPartners == true)
        await vm.loadTurnPartners()
        #expect(vm.posterId == me)
    }

    // MARK: Posting in turns

    @MainActor
    @Test func testTurnsPayloadSplitsRepsByRower() {
        let me = UUID(), a = UUID(), c = UUID(), group = UUID()
        let vm = Self.turnsModel(pieces: 6, poster: me)
        vm.segments[0].photos = [Data([1])]
        vm.caption = "Good one"
        vm.rowsInTurns = true
        vm.setTurnRowers([a, me, c])
        let payload = vm.turnsPayload(posterId: me, groupId: group, photoPaths: [:])
        #expect(payload.group == group)
        #expect(payload.rowers.map(\.userId) == [a, me, c])
        #expect(payload.rowers.allSatisfy { $0.segment.repTimesMs?.count == 2 })
        let rowerA = payload.rowers[0]
        #expect(rowerA.segment.repTimesMs == [100_001, 100_004])
        #expect(rowerA.segment.repDistancesM == [500, 500])
        #expect(rowerA.segment.distanceM == 1000)
        #expect(rowerA.segment.timeMs == 200_005)
        #expect(rowerA.segment.splitMs == 100_003)
        #expect(rowerA.segment.rate == 24)
        #expect(rowerA.segment.isInterval)
        #expect(rowerA.segment.label == .main)
        #expect(payload.rowers.map(\.isPoster) == [false, true, false])
        #expect(payload.rowers.filter { $0.caption != nil }.map(\.userId) == [me])
        #expect(payload.rowers.first { $0.isPoster }?.caption == "Good one")
        #expect(payload.rowers.filter { !$0.isPoster }.allSatisfy { $0.visibility == .everyone })
        // Live and on the leaderboards: each rower's best 500m rep goes on the 500m board.
        #expect(payload.isRanked)
        #expect(rowerA.results.map(\.distanceKey) == ["500m"])
        #expect(rowerA.results.first?.timeMs == 100_001)
        #expect(rowerA.results.first?.segmentId == rowerA.segment.id)
    }

    @MainActor
    @Test func testTurnsPayloadSkipsRowerWithNoPieces() {
        let me = UUID(), a = UUID(), c = UUID()
        let vm = Self.turnsModel(pieces: 2, poster: me)
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a, c])
        let payload = vm.turnsPayload(posterId: me, groupId: UUID(), photoPaths: [:])
        #expect(payload.rowers.count == 2)
        #expect(payload.rowers.map(\.userId) == [me, a])
    }

    @MainActor
    @Test func testTurnsPayloadRanksOnlyWithMonitorPhotos() {
        let me = UUID(), a = UUID()
        let vm = ReviewSheetViewModel(selfieJPEG: nil, isLiveCapture: false)
        vm.segments = [Self.intervalSegment(reps: 6)]
        vm.posterId = me
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        // Library photos post in turns (decision 112) and, since 2026-12-11, rank like live ones.
        #expect(vm.showsTurns)
        let ranked = vm.turnsPayload(posterId: me, groupId: UUID(), photoPaths: [:])
        #expect(ranked.isRanked)
        #expect(ranked.photoVerified)

        // A typed piece can't be checked: the whole post is then unranked.
        vm.addManualSegment()
        let typed = vm.turnsPayload(posterId: me, groupId: UUID(), photoPaths: [:])
        #expect(typed.isRanked == false)
        #expect(typed.photoVerified == false)
        #expect(typed.rowers.allSatisfy { $0.results.isEmpty })
    }

    @MainActor
    @Test func testTurnsPhotosSitInThePostersGroupFolder() {
        let me = UUID(), a = UUID(), group = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        vm.segments[0].photos = [Data([1]), Data([2]), Data([3])]
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        let paths = vm.plannedTurnsPhotoPaths(posterId: me, groupId: group)
        let payload = vm.turnsPayload(posterId: me, groupId: group, photoPaths: paths)
        let prefix = "\(me.uuidString.lowercased())/\(group.uuidString.lowercased())/"
        let all = payload.rowers.flatMap { [$0.segment.monitorPhotoPath].compactMap { $0 } + ($0.segment.screenPhotoPaths ?? []) }
        #expect(all.count == 6)
        #expect(all.allSatisfy { $0.hasPrefix(prefix) })
        // Each rower gets the workout's first photo as the monitor and the next screens after it.
        #expect(payload.rowers.allSatisfy { $0.segment.monitorPhotoPath == prefix + "0.jpg" })
        #expect(payload.rowers.allSatisfy { $0.segment.screenPhotoPaths == [prefix + "0-1.jpg", prefix + "0-2.jpg"] })
    }

    @MainActor
    @Test func testTurnsNeedThePosterToOwnAPiece() {
        let me = UUID(), a = UUID()
        let vm = Self.turnsModel(pieces: 2, poster: me)
        vm.rowsInTurns = true
        #expect(vm.turnsProblem == "Pick at least one person you rowed with.")
        vm.setTurnRowers([me, a])
        #expect(vm.turnsProblem == nil)
        vm.moveTurnPiece(0, to: a)
        #expect(vm.turnOwners == [a, a])
        #expect(vm.turnsProblem == "Give yourself at least one piece.")
        #expect(vm.postBlocker == "Give yourself at least one piece.")
    }

    @MainActor
    @Test func testTurnsNeedSomeoneElseToOwnAPiece() {
        let me = UUID(), a = UUID()
        let vm = Self.turnsModel(pieces: 2, poster: me)
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        vm.moveTurnPiece(1, to: me)
        #expect(vm.turnOwners == [me, me])
        #expect(vm.turnsProblem == "Give a piece to someone you rowed with.")
    }

    @Test func testTurnsMonitorPhotoComesFromTheFirstSegmentWithOne() {
        let typed = UUID(), photographed = UUID()
        let pieces = [
            TurnPiece(id: 0, distanceM: 500, timeMs: 100_000, rate: 24, segmentId: typed, repIndex: nil),
            TurnPiece(id: 2, distanceM: 500, timeMs: 100_000, rate: 24, segmentId: photographed, repIndex: nil),
        ]
        let segment = ReviewSheetViewModel.turnsSegment(
            for: pieces, photoPaths: [photographed: ["p/g/1.jpg", "p/g/1-1.jpg"]])
        #expect(segment.monitorPhotoPath == "p/g/1.jpg")
        #expect(segment.screenPhotoPaths == ["p/g/1-1.jpg"])
    }

    @MainActor
    @Test func testTypedPiecesAloneDoNotShowTurns() {
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        var typed = Self.intervalSegment(reps: 4)
        typed.photos = []
        vm.segments = [typed]
        #expect(vm.showsTurns == false)
    }

    @MainActor
    @Test func testWarmupBlocksPostingInTurns() {
        let me = UUID(), a = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        var warmup = Self.intervalSegment(reps: 1, label: .warmup)
        warmup.isInterval = false
        vm.segments.insert(warmup, at: 0)
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        let message = "Rowed in turns can't include a warm-up or cool-down. Remove it, or label it Main or Extra."
        #expect(vm.turnsProblem == message)
        #expect(vm.postBlocker == message)
        vm.segments[0].label = .extra
        #expect(vm.turnsProblem == nil)
    }

    @MainActor
    @Test func testTurnsUploadOnlyPhotosOfSegmentsWithPieces() {
        let me = UUID(), group = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        var cooldown = Self.intervalSegment(reps: 1, label: .cooldown)
        cooldown.isInterval = false
        vm.segments.append(cooldown)
        let paths = vm.plannedTurnsPhotoPaths(posterId: me, groupId: group)
        #expect(Set(paths.keys) == [vm.segments[0].id])
        #expect(vm.turnsPhotoSegmentIds == [vm.segments[0].id])
    }

    @MainActor
    @Test func testOverrideStaysWithItsPieceWhenPiecesShift() {
        let me = UUID(), a = UUID()
        let vm = ReviewSheetViewModel(selfieJPEG: Data([0]), isLiveCapture: true)
        vm.segments = [Self.intervalSegment(reps: 2), Self.intervalSegment(reps: 2)]
        vm.posterId = me
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        // Piece 0 (the first segment's first rep) goes to Ana.
        vm.moveTurnPiece(0, to: a)
        #expect(vm.turnOwners == [a, a, me, a])
        // The first segment goes; the second segment's first rep is now piece 0 and keeps the rotation.
        vm.segments.removeFirst()
        #expect(vm.turnOwners == [me, a])
        #expect(vm.turnOverrides.isEmpty)
    }

    @MainActor
    @Test func testTagsComeBackWhenTurnsGoOff() {
        let me = UUID(), a = UUID(), friend = UUID()
        let vm = Self.turnsModel(pieces: 4, poster: me)
        vm.taggedIds = [friend]
        vm.rowsInTurns = true
        vm.setTurnRowers([me, a])
        #expect(vm.taggedIds == [a])
        vm.rowsInTurns = false
        #expect(vm.taggedIds == [friend])
        // The section hiding (one piece left) gives them back too.
        vm.rowsInTurns = true
        #expect(vm.taggedIds == [a])
        vm.segments = [Self.intervalSegment(reps: 1)]
        #expect(vm.taggedIds == [friend])
    }

    @Test func testDeletingAPostRemovesOnlyYourOwnPhotos() {
        let me = UUID(), poster = UUID()
        let mine = "\(me.uuidString.lowercased())/s/0.jpg"
        let theirs = "\(poster.uuidString.lowercased())/g/0.jpg"
        let sneaky = "\(me.uuidString.lowercased())/../\(poster.uuidString.lowercased())/g/0.jpg"
        #expect(SessionService.ownPhotoPaths([mine, theirs, sneaky], userId: me) == [mine])
    }
}
