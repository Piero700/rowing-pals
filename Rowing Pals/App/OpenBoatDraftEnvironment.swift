//
//  OpenBoatDraftEnvironment.swift
//  Rowing Pals
//

import SwiftUI

private struct OpenBoatDraftKey: EnvironmentKey {
    static var defaultValue: OpenBoatDraft? { nil }
}

private struct SharedBoatRouteKey: EnvironmentKey {
    static var defaultValue: AppRoute? { nil }
}

extension EnvironmentValues {
    /// The coach shell's open boat (nil in the rower app).
    var openBoatDraft: OpenBoatDraft? {
        get { self[OpenBoatDraftKey.self] }
        set { self[OpenBoatDraftKey.self] = newValue }
    }

    /// The boat route whose page uses `openBoatDraft` here: the Boats pane's boat, or the boat the
    /// phone opened over the Boats tab. A boat pushed from anywhere else gets a page of its own.
    var sharedBoatRoute: AppRoute? {
        get { self[SharedBoatRouteKey.self] }
        set { self[SharedBoatRouteKey.self] = newValue }
    }
}
