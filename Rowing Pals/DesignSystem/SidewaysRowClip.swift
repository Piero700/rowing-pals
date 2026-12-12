//
//  SidewaysRowClip.swift
//  Rowing Pals
//

import SwiftUI

/// A row of pills or swatches that scrolls sideways. With the tab bar along the bottom it runs off the
/// screen's edge, unclipped, as it always has. With the tab bar on the right (the iPhone Duo) it stops at
/// the page's edge instead of drawing under the rail and the clock: it is masked at its sides, its frame reaches out
/// by the screen margin either side, and its content is inset by the same, so the first item still lines
/// up and a selection ring has room.
struct SidewaysRowClip: ViewModifier {
    @Environment(\.tabBarPlacement) private var tabBarPlacement

    func body(content: Content) -> some View {
        if tabBarPlacement == .rail {
            content
                .contentMargins(.horizontal, Tokens.Spacing.screen, for: .scrollContent)
                .padding(.horizontal, -Tokens.Spacing.screen)
                // The scroll view alone doesn't clip its row, so cut it at its sides here; above and
                // below are left open (by the same margin) so a pill's glass or a ring isn't cut.
                .mask { Rectangle().padding(.vertical, -Tokens.Spacing.screen) }
        } else {
            content.scrollClipDisabled()
        }
    }
}

extension View {
    /// Apply to a sideways `ScrollView` row on a page; see `SidewaysRowClip`.
    func sidewaysRowClip() -> some View {
        modifier(SidewaysRowClip())
    }
}
