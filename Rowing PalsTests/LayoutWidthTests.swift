//
//  LayoutWidthTests.swift
//  Rowing PalsTests
//

import Testing
import CoreGraphics
@testable import Rowing_Pals

struct LayoutWidthTests {
    @Test func boundary() {
        #expect(LayoutWidth(width: 699.5) == .compact)
        #expect(LayoutWidth(width: 700) == .wide)
        #expect(LayoutWidth(width: 402) == .compact)   // iPhone 17 Pro portrait
        #expect(LayoutWidth(width: 951) == .wide)      // Duo inner screen
    }
}
