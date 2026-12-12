//
//  CheckSplitsTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Check your splits (decision 112, Task 9): a rower someone else posted for corrects or removes
/// their reps, and what goes to `correct_turns_session` is worked out from the edited reps.
@MainActor
struct CheckSplitsTests {
    private static let segmentId = UUID()

    private static func model(isInterval: Bool = true,
                              reps: [(distanceM: Int, timeMs: Int, rate: Int)],
                              isRanked: Bool = true) -> CheckSplitsViewModel {
        CheckSplitsViewModel(sessionId: UUID(), loaded: CheckSplitsViewModel.Loaded(
            segmentId: segmentId, isInterval: isInterval,
            reps: reps.map { CheckSplitsViewModel.Loaded.Rep(distanceM: $0.distanceM, timeMs: $0.timeMs, rate: $0.rate) },
            isRanked: isRanked, tests: StandardTest.all))
    }

    @Test func testEditingARepRecomputesItsSplit() throws {
        let model = Self.model(reps: [(500, 105_000, 30), (500, 106_000, 30)])
        #expect(model.reps[0].splitMs == 105_000)

        model.reps[0].timeText = "1:44.0"

        #expect(model.reps[0].timeMs == 104_000)
        #expect(model.reps[0].splitMs == 104_000)
        let correction = try #require(model.correction())
        #expect(correction.repTimesMs == [104_000, 106_000])
        #expect(correction.repDistancesM == [500, 500])
        #expect(correction.repRates == [30, 30])
        // The 500m result is the edited rep, the faster of the two.
        #expect(correction.results.map(\.distanceKey) == ["500m"])
        #expect(correction.results.first?.timeMs == 104_000)
        #expect(correction.results.first?.segmentId == Self.segmentId)
    }

    @Test func testCannotSaveWithAnEmptyRep() {
        let model = Self.model(reps: [(500, 105_000, 30), (500, 106_000, 30)])
        #expect(model.saveBlocker == nil)

        model.reps[1].metresText = ""
        #expect(model.saveBlocker == "Every rep needs a time and metres.")
        #expect(model.correction() == nil)

        model.reps[1].metresText = "500"
        model.reps[0].timeText = ""
        #expect(model.saveBlocker == "Every rep needs a time and metres.")

        model.reps[0].timeText = "1:45.0"
        #expect(model.saveBlocker == nil)
    }

    @Test func testRemovingAllButOneRepIsAllowedButNotTheLast() throws {
        let model = Self.model(reps: [(500, 105_000, 30), (500, 106_000, 31), (500, 107_000, 32)])
        #expect(model.canRemoveReps)

        model.remove(model.reps[0].id)
        model.remove(model.reps[0].id)
        #expect(model.reps.count == 1)
        #expect(!model.canRemoveReps)

        model.remove(model.reps[0].id)
        #expect(model.reps.count == 1)
        let correction = try #require(model.correction())
        #expect(correction.repTimesMs == [107_000])
        #expect(correction.repRates == [32])
    }

    @Test func testContinuousPieceIsOneRepThatCantBeRemoved() throws {
        let model = Self.model(isInterval: false, reps: [(2000, 420_000, 24)])
        #expect(model.reps.count == 1)
        #expect(!model.isInterval)
        #expect(!model.canRemoveReps)

        model.reps[0].timeText = "6:58.0"

        #expect(model.reps[0].splitMs == 104_500)
        let correction = try #require(model.correction())
        #expect(correction.repTimesMs == [418_000])
        #expect(correction.repDistancesM == [2000])
        #expect(correction.results.map(\.distanceKey) == ["2k"])
        #expect(correction.results.first?.timeMs == 418_000)
    }

    @Test func testAPostOffTheLeaderboardsSendsNoResults() throws {
        let model = Self.model(reps: [(500, 105_000, 30)], isRanked: false)
        let correction = try #require(model.correction())
        #expect(correction.results.isEmpty)
    }
}
