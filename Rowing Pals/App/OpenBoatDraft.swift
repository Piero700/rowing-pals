//
//  OpenBoatDraft.swift
//  Rowing Pals
//

import SwiftUI

/// The one boat page the coach's Boats tab has open, with its unsaved edits (decision 118). Owned
/// by the coach shell, so the same `CrewBoatViewModel` is handed from the pane beside the boats list
/// to the phone's page when the iPhone Duo folds, and back when it unfolds. Only one boat: opening
/// another starts fresh, as on the phone. Nothing observes it; the views hold the model they were given.
final class OpenBoatDraft {
    /// The boat whose page holds `model`.
    private(set) var route: AppRoute?
    private var model: CrewBoatViewModel?
    /// The boat open over the Boats tab on the phone (the full-screen cover) when it shares this draft.
    var coverRoute: AppRoute?
    /// The boat last closed with Back on the phone, so an unfold doesn't show it beside the list again.
    var closedOnPhone: AppRoute?
    /// Set by the shell: open this boat over the tabs (on folding), and close that cover so the pane
    /// beside the list takes the boat (on unfolding).
    var handToPhone: (AppRoute) -> Void = { _ in }
    var handToPane: () -> Void = {}

    /// The page's view model for an existing boat: the open one when it is that boat, otherwise a
    /// fresh one that replaces it. nil for a new boat or any other route.
    func model(for route: AppRoute) -> CrewBoatViewModel? {
        guard let mode = Self.mode(of: route) else { return nil }
        if route == self.route, let model { return model }
        let fresh = CrewBoatViewModel(mode: mode)
        self.route = route
        model = fresh
        return fresh
    }

    /// The page closed on the phone: its edits go, as they always have.
    func clear() {
        route = nil
        model = nil
    }

    /// An existing session or saved boat's page; nil for a new boat or another route.
    static func mode(of route: AppRoute) -> CrewBoatViewModel.Mode? {
        switch route {
        case .sessionBoat(let session, let boat?): .session(session, boat: boat)
        case .savedBoat(let id?): .saved(id)
        default: nil
        }
    }
}
