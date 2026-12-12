//
//  TabRailLayoutTests.swift
//  Rowing PalsTests
//

import Testing
import CoreGraphics
@testable import Rowing_Pals

/// The wide tab rail stands in the window's right-hand safe-area strip (the unfolded iPhone Duo's
/// unused space, 2026-12-12). Where that strip is too narrow, or absent, the content gives up the
/// difference so nothing sits under the rail.
struct TabRailLayoutTests {
    private let needed = Tokens.Wide.railWidth + 2 * Tokens.Wide.railMinMargin

    @Test func duoStripHoldsTheRailWithoutTakingContentSpace() {
        let layout = TabRailLayout(trailingInset: 84)
        #expect(layout.stripWidth == max(84, needed))
        #expect(layout.contentTrailingExtra == max(0, needed - 84))
        #expect(layout.contentTrailingExtra == 0)   // the Duo's strip is wide enough
    }

    @Test func widerStripCentresTheRailInIt() {
        let layout = TabRailLayout(trailingInset: 120)
        #expect(layout.stripWidth == 120)
        #expect(layout.contentTrailingExtra == 0)
        #expect(layout.railCentreX(windowWidth: 951) == CGFloat(891))
    }

    @Test func noStripMakesRoomInTheContent() {
        let layout = TabRailLayout(trailingInset: 0)
        #expect(layout.stripWidth == needed)
        #expect(layout.contentTrailingExtra == needed)
    }

    @Test func narrowStripTopsUpTheDifference() {
        let layout = TabRailLayout(trailingInset: 40)
        #expect(layout.stripWidth == needed)
        #expect(layout.contentTrailingExtra == needed - 40)
    }

    @Test func negativeInsetIsTreatedAsNone() {
        #expect(TabRailLayout(trailingInset: -5) == TabRailLayout(trailingInset: 0))
    }
}
