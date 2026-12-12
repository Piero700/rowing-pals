//
//  DetailPane.swift
//  Rowing Pals
//

import SwiftUI

private struct IsDetailPaneKey: EnvironmentKey {
    static let defaultValue = false
}

private struct SelectedDetailRouteKey: EnvironmentKey {
    static let defaultValue: AppRoute? = nil
}

extension EnvironmentValues {
    /// The route the detail pane beside a list shows now (nil when there is no pane). The list
    /// marks the matching row as selected.
    var selectedDetailRoute: AppRoute? {
        get { self[SelectedDetailRouteKey.self] }
        set { self[SelectedDetailRouteKey.self] = newValue }
    }

    /// True inside the detail pane of a wide two-pane screen (`AdaptiveSplit`). The pane has no
    /// screen under it to go back to, so a screen leaves out its back button there.
    var isDetailPane: Bool {
        get { self[IsDetailPaneKey.self] }
        set { self[IsDetailPaneKey.self] = newValue }
    }
}
