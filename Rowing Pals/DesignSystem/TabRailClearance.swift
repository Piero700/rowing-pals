//
//  TabRailClearance.swift
//  Rowing Pals
//

import SwiftUI

/// Keeps a shell's tabs clear of the wide tab rail. The rail stands in the window's right-hand
/// safe-area strip, which the tabs already stay out of; where that strip is narrower than the rail
/// needs, or missing, the tabs give up the difference too (`TabRailLayout`). Does nothing when compact.
private struct TabRailClearance: ViewModifier {
    @Environment(\.layoutWidth) private var layoutWidth
    @State private var trailingInset: CGFloat = 0

    private var extra: CGFloat {
        layoutWidth == .wide ? TabRailLayout(trailingInset: trailingInset).contentTrailingExtra : 0
    }

    func body(content: Content) -> some View {
        content
            .safeAreaPadding(.trailing, extra)
            // Measured outside the padding, so it reads the window's own strip, not the padding added.
            .onGeometryChange(for: CGFloat.self) { proxy in
                proxy.safeAreaInsets.trailing
            } action: { inset in
                trailingInset = inset
            }
    }
}

extension View {
    /// Apply to a shell's tabs, inside `measuresLayoutWidth()`.
    func reservesTabRail() -> some View {
        modifier(TabRailClearance())
    }
}
