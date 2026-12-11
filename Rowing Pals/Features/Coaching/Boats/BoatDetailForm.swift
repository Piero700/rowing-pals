//
//  BoatDetailForm.swift
//  Rowing Pals
//

import SwiftUI

/// The chosen boat's settings in the wide middle column (decision 118): name and Save, the Boat and
/// Crew cards, Same session, Keep in Saved boats, and Delete boat.
struct BoatDetailForm: View {
    @Bindable var editor: CrewBoatViewModel
    let key: BoatKey
    let viewModel: CoachBoatsViewModel
    let workspace: BoatsWorkspace
    let onChoose: (BoatKey) -> Void

    @State private var isConfirmingDelete = false

    var body: some View {
        HStack(alignment: .center, spacing: Tokens.Spacing.tight) {
            GroupedSection {
                GroupedTextRow(label: "Boat name", placeholder: "M1 four", text: $editor.name)
            }
            HeaderSaveButton(title: "Save", isSaving: workspace.isSaving, isDisabled: !workspace.hasUnsavedChanges) {
                Task { await workspace.saveAll() }
            }
        }
        HStack(alignment: .top, spacing: Tokens.Spacing.tight) {
            BoatSetupCard(editor: editor)
                .frame(maxWidth: .infinity)
            CrewAveragesCard(averages: editor.crewAverages, isSculling: editor.type.isSculling)
                .fixedSize(horizontal: true, vertical: false)
        }
        if let sessionId = key.sessionId {
            SameSessionCard(sessionId: sessionId, selected: key, viewModel: viewModel, workspace: workspace, onChoose: onChoose)
            GroupedSection {
                GroupedToggleRow(label: "Keep in Saved boats", hint: "Add this crew to later sessions in a tap.", isOn: $editor.keepSaved)
            }
        }
        GroupedSection {
            GroupedButtonRow(title: "Delete boat", isDestructive: true) { isConfirmingDelete = true }
                .disabled(workspace.isSaving)
        }
        .alert("Delete \(editor.name.isEmpty ? "this boat" : editor.name)?", isPresented: $isConfirmingDelete) {
            Button("Delete", role: .destructive) {
                Task { _ = await workspace.delete(key) }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(editor.isSessionBoat
                 ? "It comes out of this session, and off the Feed of everyone in it."
                 : "It comes out of Saved boats. Sessions it was added to keep their boats.")
        }
        if let error = editor.errorMessage, workspace.lastErrors[key] == nil {
            GroupedError(text: error)
        }
    }
}
