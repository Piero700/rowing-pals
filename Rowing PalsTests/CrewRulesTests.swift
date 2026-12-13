//
//  CrewRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import SwiftUI
import Testing
@testable import Rowing_Pals

/// Each seat's predicted 2k, and the scale that draws the race-graphic boat bigger on the unfolded
/// iPhone Duo (decisions 113, 118).
@MainActor
struct CrewRulesTests {
    @Test func eightFillsThePaneWithinCap() {
        let ppm = CrewRules.fittedPointsPerMetre(width: 700, type: .eight)
        #expect(ppm > Tokens.Boat.Race.crewPointsPerMetre)
        #expect(ppm <= Tokens.Wide.crewPointsPerMetreMax)
        let geometry = RaceBoatGeometry(type: .eight, pointsPerMetre: ppm)
        #expect(abs(geometry.boatWidth - 700) < 1)
    }

    @Test func pairIsCappedNotStretched() {
        #expect(CrewRules.fittedPointsPerMetre(width: 926, type: .pair) == Tokens.Wide.crewPointsPerMetreMax)
    }

    @Test func narrowWidthNeverShrinksBelowThePhoneScale() {
        #expect(CrewRules.fittedPointsPerMetre(width: 300, type: .eight) == Tokens.Boat.Race.crewPointsPerMetre)
    }

    @Test func seatTimesFollowTheSeats() {
        let a = UUID(), b = UUID()
        let times = CrewRules.seatTimes(seats: [1: a, 2: b], predictions: [a: 421])
        #expect(times == [1: "7:01"])
    }

    @Test func timesGrowTheSeatButtonRows() {
        let setup = BoatSetup(type: .four, rigging: .stroke)
        let plain = RaceBoatDrawing(setup: setup, names: [:], crewing: true)
        let timed = RaceBoatDrawing(setup: setup, names: [:], crewing: true, times: [1: "7:01"])
        #expect(timed.crewButtonsHeight == plain.crewButtonsHeight
                + CGFloat(plain.crewButtonRows) * Tokens.Boat.Race.crewTimeRow)
    }
}
