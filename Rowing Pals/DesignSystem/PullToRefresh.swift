//
//  PullToRefresh.swift
//  Rowing Pals
//

import SwiftUI

extension View {
    /// Pull down to refresh. Use this, never `.refreshable` directly: iOS cancels a refresh when the screen
    /// redraws part-way through it, and the screen then showed that as an error (`CancellationError`).
    func pullToRefresh(_ action: @escaping @MainActor () async -> Void) -> some View {
        refreshable { await PullToRefresh.run(action) }
    }
}

enum PullToRefresh {
    /// Runs the reload to the end, even when the gesture that started it is cancelled.
    @MainActor
    static func run(_ action: @escaping @MainActor () async -> Void) async {
        // Its own task, so it doesn't inherit the gesture's cancellation.
        await Task { await action() }.value
    }
}
