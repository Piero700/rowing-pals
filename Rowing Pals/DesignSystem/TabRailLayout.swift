//
//  TabRailLayout.swift
//  Rowing Pals
//

import CoreGraphics

/// Whether the tab bar stands upright in the window's right-hand safe-area strip, and where
/// (user 2026-12-12). The iPhone Duo keeps that strip empty, open (951 pt window) and folded
/// (466 pt), 84 pt wide both ways; a strip at least `Tokens.Wide.railMinStrip` wide gets the rail,
/// anything narrower (a portrait iPhone has none) keeps the bottom bar.
struct TabRailLayout: Equatable {
    let placement: TabBarPlacement
    /// The strip the rail is centred in, measured in from the window's right edge.
    let stripWidth: CGFloat

    init(trailingInset: CGFloat) {
        stripWidth = max(0, trailingInset)
        placement = stripWidth >= Tokens.Wide.railMinStrip ? .rail : .bottom
    }
}
