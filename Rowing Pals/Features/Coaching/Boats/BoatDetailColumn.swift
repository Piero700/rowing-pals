//
//  BoatDetailColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Boats screen's middle column (decision 118): the rest of the chosen boat's page. Any save
/// error first, then the name with **Save** (every changed boat at once) top right, the Boat and Crew
/// cards side by side, the other boats of the same session, Keep in Saved boats, and Delete boat.
struct BoatDetailColumn: View {
    let viewModel: CoachBoatsViewModel
    let workspace: BoatsWorkspace
    let onChoose: (BoatKey) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
                BoatsSaveErrors(workspace: workspace)
                if let key = workspace.selected, let editor = workspace.editor(for: key), editor.hasLoaded {
                    BoatDetailForm(editor: editor, key: key, viewModel: viewModel, workspace: workspace, onChoose: onChoose)
                }
                Color.clear.frame(height: Tokens.Spacing.tabScrollBottom)
            }
        }
        .scrollIndicators(.hidden)
        .tracksFloatingBar()
    }
}
