//
//  CrewRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import SwiftUI
import Testing
@testable import Rowing_Pals

/// Each seat's predicted 2k, and the seat spacing that draws the boat bigger on the unfolded
/// iPhone Duo (decision 118).
@MainActor
struct CrewRulesTests {
    @Test func eightFillsInnerScreenWithinCap() {
        let s = CrewRules.fittedSpacing(width: 926, type: .eight)
        #expect(s > Tokens.Boat.crewSeatSpacing)
        #expect(s <= Tokens.Wide.crewSeatSpacingMax)
        let layout = SidewaysBoatDrawing.Layout(type: .eight, style: .crewing, spacing: s)
        #expect(abs(layout.width - 926) < 1)
    }

    @Test func pairIsCappedNotStretched() {
        #expect(CrewRules.fittedSpacing(width: 926, type: .pair) == Tokens.Wide.crewSeatSpacingMax)
    }

    @Test func narrowWidthNeverShrinksBelowThePhoneSpacing() {
        #expect(CrewRules.fittedSpacing(width: 300, type: .eight) == Tokens.Boat.crewSeatSpacing)
    }

    @Test func seatTimesFollowTheSeats() {
        let a = UUID(), b = UUID()
        let times = CrewRules.seatTimes(seats: [1: a, 2: b], predictions: [a: 421])
        #expect(times == [1: "7:01"])
    }

    @Test func timesGrowTheDrawingByOneRow() {
        let plain = SidewaysBoatDrawing.Layout(type: .four, style: .crewing)
        let timed = SidewaysBoatDrawing.Layout(type: .four, style: .crewing, showsTimes: true)
        #expect(timed.height == plain.height + Tokens.Boat.sidewaysTimeRow)
    }
}
