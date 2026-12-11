//
//  ReadableColumn.swift
//  Rowing Pals
//

import SwiftUI

/// Keeps a single-column form or detail screen to a readable width on the unfolded iPhone Duo
/// (decision 118), centred in the window. Does nothing when compact.
private struct ReadableColumn: ViewModifier {
    @Environment(\.layoutWidth) private var layoutWidth

    func body(content: Content) -> some View {
        if layoutWidth == .wide {
            content
                .frame(maxWidth: Tokens.Wide.formMaxWidth)
                .frame(maxWidth: .infinity)
                // The bands either side match the screen's own ground.
                .background(Tokens.Base.ground.ignoresSafeArea())
        } else {
            content
        }
    }
}

extension View {
    /// Caps the width at `Tokens.Wide.formMaxWidth` and centres it, when the window is wide.
    func readableColumn() -> some View {
        modifier(ReadableColumn())
    }
}
