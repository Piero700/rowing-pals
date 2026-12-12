//
//  TabRailLayout.swift
//  Rowing Pals
//

import CoreGraphics

/// Where the wide tab rail stands (user 2026-12-12): in the window's right-hand safe-area strip,
/// the unfolded iPhone Duo's unused space (about 84 pt), so it takes nothing from the panes. A strip
/// too narrow for the rail, or none at all (another orientation), is topped up by moving the
/// content in by the difference, so nothing ever sits under the rail.
struct TabRailLayout: Equatable {
    /// The width of the strip the rail is centred in, measured in from the window's right edge.
    let stripWidth: CGFloat
    /// Extra room the content leaves on its right, beyond the safe area, for the rail.
    let contentTrailingExtra: CGFloat

    init(trailingInset: CGFloat) {
        let inset = max(0, trailingInset)
        let needed = Tokens.Wide.railWidth + 2 * Tokens.Wide.railMinMargin
        stripWidth = max(inset, needed)
        contentTrailingExtra = stripWidth - inset
    }

    /// The rail's centre, across a window this wide.
    func railCentreX(windowWidth: CGFloat) -> CGFloat {
        windowWidth - stripWidth / 2
    }
}
