//
//  BoatsSaveErrors.swift
//  Rowing Pals
//

import SwiftUI

/// What went wrong in the last Save or Discard of the wide Boats screen (decision 118), boat by boat.
/// After a save that failed part-way it offers **Try again** (save again) and **Undo changes** (put
/// every boat back as it was); when only a saved boat is still to be put back, Try again.
struct BoatsSaveErrors: View {
    let workspace: BoatsWorkspace

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Grouped.radius, style: .continuous)

    private var isPartial: Bool { workspace.partialSave != nil }
    private var owesSavedBoats: Bool { !workspace.savedBoatsToPutBack.isEmpty }

    /// Whether there is anything to show, so a page can leave out the space around it.
    static func isShown(for workspace: BoatsWorkspace) -> Bool {
        !workspace.lastErrors.isEmpty || workspace.partialSave != nil || !workspace.savedBoatsToPutBack.isEmpty
    }

    var body: some View {
        if Self.isShown(for: workspace) {
            VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                if isPartial {
                    Text("Some boats saved and some didn’t. Try again to finish, or undo to put every boat back as it was.")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.Ink.primary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                ForEach(workspace.lastErrors.sorted { $0.key.dragID < $1.key.dragID }, id: \.key) { key, error in
                    Text("\(name(key)): \(error)")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if isPartial || owesSavedBoats {
                    HStack(spacing: Tokens.Spacing.tight) {
                        Button("Try again") { Task { await workspace.saveAll() } }
                            .buttonStyle(.rpGlassCompact)
                        if isPartial {
                            Button("Undo changes") { Task { await workspace.discardAll() } }
                                .buttonStyle(.rpGlassCompact)
                        }
                        if workspace.isSaving { ProgressView() }
                    }
                    .disabled(workspace.isSaving)
                }
            }
            .padding(Tokens.Spacing.loose)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Self.shape.fill(Tokens.Surface.card))
            .overlay { Self.shape.strokeBorder(Tokens.System.error, lineWidth: Tokens.Grouped.hairline) }
        }
    }

    private func name(_ key: BoatKey) -> String {
        let name = workspace.editor(for: key)?.name ?? ""
        return name.isEmpty ? "A boat" : name
    }
}
