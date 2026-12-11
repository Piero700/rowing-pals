//
//  DetailPane.swift
//  Rowing Pals
//

import SwiftUI

private struct IsDetailPaneKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// True inside the detail pane of a wide two-pane screen (`AdaptiveSplit`). The pane has no
    /// screen under it to go back to, so a screen leaves out its back button there.
    var isDetailPane: Bool {
        get { self[IsDetailPaneKey.self] }
        set { self[IsDetailPaneKey.self] = newValue }
    }
}
