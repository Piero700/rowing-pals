//
//  CoachBoatsWideView.swift
//  Rowing Pals
//

import SwiftUI

/// The coach's Boats tab on a wide window (decision 118): the chosen boat across the full width at
/// the top, big enough to read every seat, then three columns that scroll on their own: the sessions'
/// boats and the saved boats, the rest of the chosen boat's page, and who isn't seated.
/// Everything edited lives in the shell's `BoatsWorkspace`, so folding and unfolding keep it.
struct CoachBoatsWideView: View {
    let viewModel: CoachBoatsViewModel
    let workspace: BoatsWorkspace

    @State private var isConfirming = false

    var body: some View {
        VStack(spacing: Tokens.Wide.paneGap) {
            BoatBand(viewModel: viewModel, workspace: workspace)
            HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
                BoatsListColumn(viewModel: viewModel, workspace: workspace, onChoose: choose)
                    .frame(width: Tokens.Wide.boatsListWidth)
                BoatDetailColumn(viewModel: viewModel, workspace: workspace, onChoose: choose)
                    .frame(maxWidth: .infinity)
                UnseatedColumn(workspace: workspace)
                    .frame(width: Tokens.Wide.unseatedWidth)
            }
            .frame(maxHeight: .infinity)
        }
        .padding(.horizontal, Tokens.Spacing.screen)
        .padding(.top, Tokens.Spacing.caption)
        .dismissesKeyboardOnTap()
        .saveChangesAlert(isPresented: $isConfirming, changedBoats: workspace.dirtyKeys.count,
                          onSave: { Task { await workspace.saveAndContinue() } },
                          onDiscard: { Task { await workspace.discardAndContinue() } },
                          onCancel: { workspace.cancelPending() })
    }

    /// Shows the boat, or asks "Save changes?" first when anything is unsaved.
    private func choose(_ key: BoatKey) {
        if workspace.select(key) == .needsConfirm { isConfirming = true }
    }
}
