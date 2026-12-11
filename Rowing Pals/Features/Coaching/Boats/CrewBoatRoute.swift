//
//  CrewBoatRoute.swift
//  Rowing Pals
//

import SwiftUI

/// Opens a boat's crew page (decision 118). When the coach's Boats workspace already holds a draft of
/// this boat, the page edits that draft, so the folded and unfolded screens show the same changes;
/// otherwise the page has its own editor, as before. The choice is made once, when the page opens.
/// A shared draft with nothing unsaved is fetched again first (loading meanwhile), so a draft loaded
/// the last time the phone was unfolded can't save over newer changes.
struct CrewBoatRoute: View {
    let mode: CrewBoatViewModel.Mode

    private enum Phase {
        case deciding
        case shared(CrewBoatViewModel, BoatsWorkspace, BoatKey)
        case own
    }

    @Environment(BoatsWorkspace.self) private var workspace: BoatsWorkspace?
    @Environment(\.dismiss) private var dismiss
    @State private var phase = Phase.deciding

    var body: some View {
        switch phase {
        case .deciding:
            CrewBoatLoading(isSessionBoat: isSessionBoat) { dismiss() }
                .task { await decide() }
        case .shared(let editor, let workspace, let key):
            CrewBoatView(editor: editor, workspace: workspace, key: key)
        case .own:
            CrewBoatView(mode: mode)
        }
    }

    private var isSessionBoat: Bool {
        if case .session = mode { true } else { false }
    }

    private func decide() async {
        guard let workspace, let key = BoatKey(mode: mode), let editor = workspace.editor(for: key) else {
            phase = .own
            return
        }
        await workspace.refreshIfClean(key)
        phase = .shared(editor, workspace, key)
    }
}
