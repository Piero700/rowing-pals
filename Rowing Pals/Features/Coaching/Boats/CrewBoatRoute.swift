//
//  CrewBoatRoute.swift
//  Rowing Pals
//

import SwiftUI

/// Opens a boat's crew page (decision 118). When the coach's Boats workspace already holds a draft of
/// this boat, the page edits that draft, so the folded and unfolded screens show the same changes;
/// otherwise the page has its own editor, as before. The choice is made once, when the page opens.
struct CrewBoatRoute: View {
    let mode: CrewBoatViewModel.Mode

    @Environment(BoatsWorkspace.self) private var workspace: BoatsWorkspace?
    /// nil until decided; then the workspace's draft, or none.
    @State private var shared: CrewBoatViewModel??

    var body: some View {
        switch shared {
        case .none:
            Tokens.Base.ground
                .ignoresSafeArea()
                .onAppear { shared = .some(workspace?.existingEditor(for: mode)) }
        case .some(let editor?):
            if let workspace {
                CrewBoatView(editor: editor, workspace: workspace)
            } else {
                CrewBoatView(mode: mode)
            }
        case .some(.none):
            CrewBoatView(mode: mode)
        }
    }
}
