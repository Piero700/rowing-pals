//
//  CalendarSelectionEdge.swift
//  Rowing Pals
//

import SwiftUI

/// The brand edge round the session, water session or race open beside the wide rower Calendar's
/// list. The edge sits just outside the row's own content, so the row's layout does not move.
struct CalendarSelectionEdge: ViewModifier {
    let isSelected: Bool

    func body(content: Content) -> some View {
        content
            .padding(.horizontal, Tokens.Spacing.chip)
            .padding(.vertical, Tokens.Spacing.caption)
            .overlay {
                if isSelected {
                    RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)
                        .strokeBorder(Tokens.Accent.brand, lineWidth: Tokens.Wide.selectedEdge)
                        .allowsHitTesting(false)
                }
            }
            .padding(.horizontal, -Tokens.Spacing.chip)
            .padding(.vertical, -Tokens.Spacing.caption)
    }
}

extension View {
    /// Marks this row as the one open in the detail pane.
    func calendarSelectionEdge(_ isSelected: Bool) -> some View {
        modifier(CalendarSelectionEdge(isSelected: isSelected))
    }
}
