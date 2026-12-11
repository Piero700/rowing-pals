//
//  ReadableColumn.swift
//  Rowing Pals
//

import SwiftUI

/// Keeps a single-column form or detail screen to a readable width on the unfolded iPhone Duo
/// (decision 118), centred in the window. Does nothing when compact.
private struct ReadableColumn: ViewModifier {
    @Environment(\.layoutWidth) private var layoutWidth
    let isEnabled: Bool

    /// One view path whatever the width, so a screen's state survives a fold or unfold.
    func body(content: Content) -> some View {
        let isCapped = isEnabled && layoutWidth == .wide
        content
            .frame(maxWidth: isCapped ? Tokens.Wide.formMaxWidth : .infinity)
            .frame(maxWidth: .infinity)
            // The bands either side match the screen's own ground; nothing is drawn when compact.
            .background((isCapped ? Tokens.Base.ground : Color.clear).ignoresSafeArea())
    }
}

extension View {
    /// Caps the width at `Tokens.Wide.formMaxWidth` and centres it, when the window is wide.
    func readableColumn(isEnabled: Bool = true) -> some View {
        modifier(ReadableColumn(isEnabled: isEnabled))
    }
}
