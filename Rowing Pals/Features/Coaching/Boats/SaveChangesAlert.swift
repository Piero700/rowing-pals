//
//  SaveChangesAlert.swift
//  Rowing Pals
//

import SwiftUI

/// "Save changes?" (decision 118): asked before choosing another boat or leaving the Boats tab while
/// boats have unsaved changes. Save stores every changed boat, Discard drops the drafts, Cancel stays.
struct SaveChangesAlert: ViewModifier {
    @Binding var isPresented: Bool
    let changedBoats: Int
    let onSave: () -> Void
    let onDiscard: () -> Void
    let onCancel: () -> Void

    /// "You’ve changed 1 boat and haven’t saved." A save still owed with no draft left counts as one.
    static func message(changedBoats: Int) -> String {
        let count = max(changedBoats, 1)
        return "You’ve changed \(count) boat\(count == 1 ? "" : "s") and haven’t saved."
    }

    func body(content: Content) -> some View {
        content.alert("Save changes?", isPresented: $isPresented) {
            Button("Save", action: onSave)
            Button("Discard", role: .destructive, action: onDiscard)
            Button("Cancel", role: .cancel, action: onCancel)
        } message: {
            Text(Self.message(changedBoats: changedBoats))
        }
    }
}

extension View {
    func saveChangesAlert(isPresented: Binding<Bool>, changedBoats: Int, onSave: @escaping () -> Void,
                          onDiscard: @escaping () -> Void, onCancel: @escaping () -> Void) -> some View {
        modifier(SaveChangesAlert(isPresented: isPresented, changedBoats: changedBoats, onSave: onSave,
                                  onDiscard: onDiscard, onCancel: onCancel))
    }
}
