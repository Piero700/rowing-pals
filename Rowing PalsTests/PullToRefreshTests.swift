//
//  PullToRefreshTests.swift
//  Rowing PalsTests
//

import Testing
@testable import Rowing_Pals

@MainActor
struct PullToRefreshTests {
    /// iOS cancels the gesture's task when the screen redraws; the reload itself must not notice.
    @Test func aCancelledGestureStillFinishesTheReload() async {
        var wasCancelled: Bool?
        let gesture = Task { @MainActor in
            await PullToRefresh.run {
                try? await Task.sleep(for: .milliseconds(20))
                wasCancelled = Task.isCancelled
            }
        }
        gesture.cancel()
        await gesture.value
        #expect(wasCancelled == false)
    }

    /// The spinner stays until the reload is done.
    @Test func itWaitsForTheReload() async {
        var isDone = false
        await PullToRefresh.run {
            try? await Task.sleep(for: .milliseconds(20))
            isDone = true
        }
        #expect(isDone)
    }
}
