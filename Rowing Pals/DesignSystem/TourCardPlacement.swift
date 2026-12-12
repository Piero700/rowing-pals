//
//  TourCardPlacement.swift
//  Rowing Pals
//

import CoreGraphics

/// Where the first-run tour's card goes when the tab bar is the rail on the right: to the rail's
/// left, its trailing edge a card gap from the highlighted control, level with it, and kept inside
/// the safe area. (With the bottom bar, the card sits above the control, as before.)
enum TourCardPlacement {
    /// - Parameters:
    ///   - hole: the highlighted control's cut-out.
    ///   - cardHeight: the card's height at the width it is given.
    ///   - bounds: the safe area the card must stay inside.
    static func besideRail(hole: CGRect, cardHeight: CGFloat, bounds: CGRect) -> CGRect {
        let maxX = hole.minX - Tokens.Tour.cardGap
        let room = maxX - (bounds.minX + Tokens.Spacing.screen)
        let width = max(0, min(Tokens.Tour.railCardMaxWidth, room))
        let highest = bounds.minY
        let lowest = max(highest, bounds.maxY - cardHeight)
        let minY = min(max(hole.midY - cardHeight / 2, highest), lowest)
        return CGRect(x: maxX - width, y: minY, width: width, height: cardHeight)
    }

    /// The width the card is laid out at beside the rail.
    static func widthBesideRail(hole: CGRect, bounds: CGRect) -> CGFloat {
        besideRail(hole: hole, cardHeight: 0, bounds: bounds).width
    }
}
