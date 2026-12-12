//
//  LayoutWidthTests.swift
//  Rowing PalsTests
//

import Testing
import CoreGraphics
@testable import Rowing_Pals

struct LayoutWidthTests {
    /// The iPhone Duo's right-hand strip, open and folded.
    private static let duoStrip: CGFloat = 84

    @Test func boundary() {
        #expect(LayoutWidth(width: 699.5, trailingInset: Self.duoStrip) == .compact)
        #expect(LayoutWidth(width: 700, trailingInset: Self.duoStrip) == .wide)
        #expect(LayoutWidth(width: 951, trailingInset: Self.duoStrip) == .wide)      // Duo inner screen
        #expect(LayoutWidth(width: 466, trailingInset: Self.duoStrip) == .compact)   // Duo folded
    }

    /// A conventional phone stays the phone, upright or on its side (user 2026-12-12).
    @Test func ordinaryIPhoneStaysCompact() {
        #expect(LayoutWidth(width: 402, trailingInset: 0) == .compact)       // iPhone 17 Pro portrait
        #expect(LayoutWidth(width: 874, trailingInset: 62) == .compact)      // iPhone 17 Pro landscape
        #expect(LayoutWidth(width: 956, trailingInset: 62) == .compact)      // Pro Max landscape
        #expect(LayoutWidth(width: 951, trailingInset: 0) == .compact)       // wide window, no strip
    }

    /// The strip's edge: exactly the rail's least width is enough.
    @Test func stripBoundary() {
        #expect(LayoutWidth(width: 951, trailingInset: Tokens.Wide.railMinStrip) == .wide)
        #expect(LayoutWidth(width: 951, trailingInset: Tokens.Wide.railMinStrip - 0.5) == .compact)
    }
}
