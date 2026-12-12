//
//  TabRailLayoutTests.swift
//  Rowing PalsTests
//

import Testing
import CoreGraphics
@testable import Rowing_Pals

/// The tab bar stands upright in the window's right-hand safe-area strip wherever there is one wide
/// enough (the iPhone Duo, open and folded: user 2026-12-12, "do it on the side when closed also"),
/// and stays the bottom bar everywhere else.
struct TabRailLayoutTests {
    @Test func duoInnerScreenGetsTheRail() {
        let layout = TabRailLayout(trailingInset: 84)   // measured: 951 x 669, inset 84
        #expect(layout.placement == .rail)
        #expect(layout.stripWidth == 84)
    }

    @Test func duoOuterScreenGetsTheRail() {
        let layout = TabRailLayout(trailingInset: 84)   // measured: 466 x 678, inset 84
        #expect(layout.placement == .rail)
        #expect(layout.stripWidth == 84)
    }

    @Test func noStripKeepsTheBottomBar() {
        #expect(TabRailLayout(trailingInset: 0).placement == .bottom)       // a portrait iPhone
        #expect(TabRailLayout(trailingInset: -5).placement == .bottom)
    }

    @Test func aStripTooNarrowForTheRailKeepsTheBottomBar() {
        #expect(TabRailLayout(trailingInset: Tokens.Wide.railMinStrip - 1).placement == .bottom)
        #expect(TabRailLayout(trailingInset: Tokens.Wide.railMinStrip).placement == .rail)
    }

    @Test func theSmallestStripStillHoldsTheRailAndTheLogCircle() {
        #expect(Tokens.Wide.railMinStrip >= Tokens.Wide.railWidth)
        #expect(Tokens.Wide.railMinStrip >= Tokens.Size.tabBarHeight)
        #expect(Tokens.Wide.railMinStrip <= 84)
    }

    @Test func bottomMarginFollowsThePlacement() {
        #expect(TabBarPlacement.bottom.scrollBottom == Tokens.Spacing.tabScrollBottom)
        #expect(TabBarPlacement.rail.scrollBottom == Tokens.Wide.scrollBottom)
    }

    @Test func tourCardSitsLeftOfTheRailAlignedWithTheTab() {
        let frame = TourCardPlacement.besideRail(
            hole: CGRect(x: 880, y: 300, width: 60, height: 56), cardHeight: 150,
            bounds: CGRect(x: 0, y: 0, width: 951, height: 669))
        #expect(frame.maxX == 880 - Tokens.Tour.cardGap)
        #expect(frame.width == Tokens.Tour.railCardMaxWidth)
        #expect(frame.midY == 328)
    }

    @Test func tourCardIsClampedInsideTheScreen() {
        let bounds = CGRect(x: 0, y: 40, width: 466, height: 600)   // already the safe area
        let high = TourCardPlacement.besideRail(
            hole: CGRect(x: 400, y: 45, width: 60, height: 56), cardHeight: 200, bounds: bounds)
        #expect(high.minY == 40)
        let low = TourCardPlacement.besideRail(
            hole: CGRect(x: 400, y: 620, width: 60, height: 40), cardHeight: 200, bounds: bounds)
        #expect(low.maxY == 640)
        // A narrow window: the card takes what is left of the rail, inside the side margin.
        #expect(high.minX >= bounds.minX + Tokens.Spacing.screen)
    }
}
