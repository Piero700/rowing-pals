//
//  AdaptiveSplitRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Which routes a wide two-pane screen keeps in its detail pane, and what the pane shows
/// when the chosen one has gone (decision 118).
struct AdaptiveSplitRulesTests {
    let id = UUID()

    @Test func feedCapturesPostOnly() {
        #expect(AdaptiveSplitRules.capturesInDetail(.post(id), kind: .feed))
        #expect(!AdaptiveSplitRules.capturesInDetail(.profile(id), kind: .feed))
        #expect(!AdaptiveSplitRules.capturesInDetail(.checkSplits(sessionId: id), kind: .feed))
    }

    @Test func coachWorkoutsCapturesResultsAndNotebook() {
        #expect(AdaptiveSplitRules.capturesInDetail(.workoutResults(id), kind: .coachWorkouts))
        // The notepad opens over the whole window, as on the phone, from the pencil and the list alike.
        #expect(!AdaptiveSplitRules.capturesInDetail(.notepad(id), kind: .coachWorkouts))
        #expect(AdaptiveSplitRules.capturesInDetail(.notebook, kind: .coachWorkouts))
        #expect(!AdaptiveSplitRules.capturesInDetail(.editWorkout(id), kind: .coachWorkouts))
    }

    @Test func rowerCalendarCapturesPracticeEventWater() {
        #expect(AdaptiveSplitRules.capturesInDetail(.practice(id), kind: .rowerCalendar))
        #expect(AdaptiveSplitRules.capturesInDetail(.event(id), kind: .rowerCalendar))
        #expect(AdaptiveSplitRules.capturesInDetail(.rowerWaterSession(id), kind: .rowerCalendar))
    }

    @Test func coachRowersCapturesRowerOnly() {
        #expect(AdaptiveSplitRules.capturesInDetail(.coachRower(id), kind: .coachRowers))
        #expect(!AdaptiveSplitRules.capturesInDetail(.profile(id), kind: .coachRowers))
    }

    @Test func coachBoatsCapturesExistingBoatsOnly() {
        #expect(AdaptiveSplitRules.capturesInDetail(.sessionBoat(session: id, boat: UUID()), kind: .coachBoats))
        #expect(AdaptiveSplitRules.capturesInDetail(.savedBoat(id), kind: .coachBoats))
        #expect(!AdaptiveSplitRules.capturesInDetail(.sessionBoat(session: id, boat: nil), kind: .coachBoats))
        #expect(!AdaptiveSplitRules.capturesInDetail(.savedBoat(nil), kind: .coachBoats))
        #expect(!AdaptiveSplitRules.capturesInDetail(.waterSession(id), kind: .coachBoats))
    }

    @Test func foldingHandsOnlyTheBoatsPaneBoatToThePhone() {
        let boat = AppRoute.savedBoat(id)
        #expect(AdaptiveSplitRules.handsToPhone(boat, kind: .coachBoats) == boat)
        #expect(AdaptiveSplitRules.handsToPhone(nil, kind: .coachBoats) == nil)
        #expect(AdaptiveSplitRules.handsToPhone(.savedBoat(nil), kind: .coachBoats) == nil)
        #expect(AdaptiveSplitRules.handsToPhone(.coachRower(id), kind: .coachRowers) == nil)
        #expect(AdaptiveSplitRules.takesFromPhone(boat, kind: .coachBoats) == boat)
        #expect(AdaptiveSplitRules.takesFromPhone(boat, kind: .coachRowers) == nil)
    }

    @MainActor @Test func theOpenBoatKeepsOneModelPerBoat() {
        let draft = OpenBoatDraft()
        let boat = AppRoute.sessionBoat(session: id, boat: UUID())
        let first = draft.model(for: boat)
        #expect(first != nil)
        // The pane's page and the phone's page get the same model, so edits go with it.
        #expect(draft.model(for: boat) === first)
        // Another boat starts fresh and replaces it; going back starts fresh too.
        let other = draft.model(for: .savedBoat(UUID()))
        #expect(other !== first)
        #expect(draft.model(for: boat) !== first)
        // A new boat is never shared.
        #expect(draft.model(for: .savedBoat(nil)) == nil)
        draft.clear()
        #expect(draft.route == nil)
    }

    @MainActor @Test func closingTheBoatsPaneReopensAFreshUnloadedModel() {
        #expect(AdaptiveSplitRules.closingPaneDropsDraft(kind: .coachBoats))
        #expect(!AdaptiveSplitRules.closingPaneDropsDraft(kind: .coachRowers))
        let draft = OpenBoatDraft()
        let boat = AppRoute.savedBoat(id)
        let before = draft.model(for: boat)
        // The pane closes (a save or delete went through): the draft goes with it.
        draft.clear()
        let after = draft.model(for: boat)
        #expect(after !== before)
        #expect(after?.hasLoaded == false)
    }

    @Test func aBoatClosedOnThePhoneIsNotShownAgainOnUnfolding() {
        let boat = AppRoute.savedBoat(id), other = AppRoute.savedBoat(UUID())
        #expect(AdaptiveSplitRules.selection(boat, afterPhoneClosed: boat) == nil)
        #expect(AdaptiveSplitRules.selection(other, afterPhoneClosed: boat) == other)
        #expect(AdaptiveSplitRules.selection(boat, afterPhoneClosed: nil) == boat)
        #expect(AdaptiveSplitRules.selection(nil, afterPhoneClosed: boat) == nil)
    }

    @Test func staleSelectionFallsBack() {
        let gone = AppRoute.post(UUID()), fallback = AppRoute.post(id)
        #expect(AdaptiveSplitRules.shownDetail(selected: gone, fallback: fallback, stillExists: { $0 == fallback }) == fallback)
        #expect(AdaptiveSplitRules.shownDetail(selected: nil, fallback: nil, stillExists: { _ in true }) == nil)
    }

    @Test func existingSelectionIsKept() {
        let chosen = AppRoute.post(id), fallback = AppRoute.post(UUID())
        #expect(AdaptiveSplitRules.shownDetail(selected: chosen, fallback: fallback, stillExists: { _ in true }) == chosen)
        #expect(AdaptiveSplitRules.shownDetail(selected: nil, fallback: fallback, stillExists: { _ in true }) == fallback)
    }

    @Test func selectionMissingFromLiveSetFallsBack() {
        let chosen = AppRoute.post(id), fallback = AppRoute.post(UUID())
        #expect(AdaptiveSplitRules.shownDetail(selected: chosen, fallback: fallback, live: [fallback]) == fallback)
        #expect(AdaptiveSplitRules.shownDetail(selected: chosen, fallback: fallback, live: [chosen, fallback]) == chosen)
    }

    @Test func nilLiveSetKeepsSelection() {
        let chosen = AppRoute.post(id), fallback = AppRoute.post(UUID())
        #expect(AdaptiveSplitRules.shownDetail(selected: chosen, fallback: fallback, live: nil) == chosen)
    }

    @Test func liveRoutesPreferenceTakesTheLatestPublisher() {
        var value: Set<AppRoute>? = nil
        LiveDetailRoutesKey.reduce(value: &value, nextValue: { [.post(id)] })
        #expect(value == [.post(id)])
        LiveDetailRoutesKey.reduce(value: &value, nextValue: { nil })
        #expect(value == [.post(id)])
    }
}
